"""Execute the actual blueprint wait template; requires Jinja2 and PyYAML."""
import json
import unittest
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
import jinja2
from jinja2.nativetypes import NativeEnvironment
import yaml

class BlueprintLoader(yaml.SafeLoader):
    pass
BlueprintLoader.add_constructor('!input', lambda loader, node: loader.construct_scalar(node))
BLUEPRINT = yaml.load((Path(__file__).parents[1] / 'blueprints/automation/ring_view/doorbell_notification.yaml').read_text(), Loader=BlueprintLoader)
WAIT = next(action['wait_template'] for action in BLUEPRINT['actions'] if 'wait_template' in action)

def timestamp(value, default=None):
    try:
        return float(value)
    except (ValueError, TypeError):
        try:
            return datetime.fromisoformat(value.replace('Z', '+00:00')).timestamp()
        except (ValueError, TypeError, AttributeError):
            return default

class States:
    def __init__(self, age, event_id):
        self.age = age
        self.preview = SimpleNamespace(state='idle', attributes={'last_video_id': event_id, 'video_url': 'https://example.test/clip.mp4'}, last_updated='2026-10-01T12:00:00Z')
    def __getitem__(self, key):
        return self.preview
    def __call__(self, key):
        return self.age

class CompatibilityTests(unittest.TestCase):
    def test_minimum_core_version(self):
        manifest = json.loads((Path(__file__).parents[1] / "hacs.json").read_text())
        self.assertEqual(manifest["homeassistant"], "2026.12.2")
        self.assertEqual(BLUEPRINT["blueprint"]["homeassistant"]["min_version"], manifest["homeassistant"])


class DingTests(unittest.TestCase):
    def test_retained_seconds_milliseconds_and_stale_changes(self):
        now = datetime(2026, 10, 1, tzinfo=timezone.utc)
        template = jinja2.Environment().from_string(BLUEPRINT['conditions'][0]['value_template'])
        for before in ['off', 'unavailable', 'on']:
            for delta, units, expected in [(-8, 1, True), (-8, 1000, True), (-60, 1, False), (10, 1000, False)]:
                def sensor(state, ts):
                    return SimpleNamespace(entity_id='binary_sensor.ding', state=state,
                                           attributes={'lastDing': ts}, last_updated=now)
                trigger = SimpleNamespace(platform='state', from_state=sensor(before, now.timestamp()-120),
                                          to_state=sensor('on', (now.timestamp()+delta)*units))
                value = template.render(trigger=trigger, now=lambda: now, as_timestamp=timestamp)
                self.assertEqual(value.strip() == 'True', expected)

    def test_markerless_battery_update_does_not_repeat_a_press(self):
        now = datetime(2026, 10, 1, tzinfo=timezone.utc)
        template = jinja2.Environment(undefined=jinja2.StrictUndefined).from_string(BLUEPRINT['conditions'][0]['value_template'])
        for before, expected in [('off', True), ('on', False)]:
            def sensor(state, battery, seconds):
                return SimpleNamespace(entity_id='binary_sensor.ding', state=state,
                                       attributes={'battery_level': battery}, last_updated=now.timestamp()-seconds)
            trigger = SimpleNamespace(platform='state', from_state=sensor(before, 75, 4), to_state=sensor('on', 74, 0))
            value = template.render(trigger=trigger, now=lambda: now, as_timestamp=timestamp)
            self.assertEqual(value.strip() == 'True', expected)

    def test_plain_doorbell_event_types(self):
        now = datetime(2026, 10, 1, tzinfo=timezone.utc)
        template = jinja2.Environment(undefined=jinja2.StrictUndefined).from_string(BLUEPRINT['conditions'][0]['value_template'])
        for kind in ['press', 'single_press', 'ding', 'ring', 'motion', 'release']:
            for device in ['doorbell', 'button']:
                after = SimpleNamespace(entity_id='event.ding', state=now.isoformat(),
                    attributes={'device_class': device, 'event_type': kind})
                trigger = SimpleNamespace(platform='state', from_state=None, to_state=after)
                value = template.render(trigger=trigger, now=lambda: now, as_timestamp=timestamp)
                expected = kind == 'ring' or (device == 'doorbell' and kind in ['press', 'single_press', 'ding'])
                self.assertEqual(value.strip() == 'True', expected, (device, kind))

    def test_missing_preview_preserves_initial_notification(self):
        env = jinja2.Environment(undefined=jinja2.StrictUndefined)
        context = dict(states={'camera.front': None}, preview_camera_id='camera.front',
                       recording_timestamp_id='', doorbell_pressed_at=100, as_timestamp=timestamp)
        for key in ['preview_kind', 'preview_updated_before', 'recording_time_before', 'preview_marker_before']:
            context[key] = env.from_string(BLUEPRINT['variables'][key]).render(context).strip()
        self.assertEqual(context['preview_kind'], 'unavailable')
        self.assertEqual(env.from_string(WAIT).render(context).strip(), 'False')

    def test_snapshot_age_and_unavailable_camera(self):
        now = datetime(2026, 10, 1, tzinfo=timezone.utc)
        for age, state, expected in [(2700, 'idle', False), (1, 'idle', True), (1, 'unavailable', False)]:
            obj = SimpleNamespace(state=state, attributes={'timestamp': (now.timestamp()-age)*1000})
            result = jinja2.Environment().from_string(WAIT).render(states={'cam': obj}, preview_camera_id='cam',
                preview_kind='snapshot', preview_marker_before=now.timestamp()-3600, doorbell_pressed_at=now.timestamp()-4,
                now=lambda: now, as_timestamp=timestamp)
            self.assertEqual(result.strip() == 'True', expected)

class RecordingFreshnessTests(unittest.TestCase):
    def render(self, age, event_id='new', sensor='sensor.age'):
        now = datetime(2026, 10, 1, 12, 0, 10, tzinfo=timezone.utc)
        return jinja2.Environment().from_string(WAIT).render(
            states=States(age, event_id), preview_camera_id='camera.recording',
            preview_kind='recording', preview_marker_before='old',
            recording_timestamp_id=sensor, doorbell_pressed_at=now.timestamp()-10,
            as_timestamp=timestamp, now=lambda: now,
        ).strip() == 'True'
    def test_unchanged_id_requires_fresh_timestamp_already_present_before_notification(self):
        now = datetime(2026, 10, 1, 12, 0, 10, tzinfo=timezone.utc)
        press = now.timestamp()-10
        for age, expected in [(0, False), (press-50, False), (press, True)]:
            result = jinja2.Environment().from_string(WAIT).render(
                states=States(press, 'old'), preview_camera_id='camera.recording', preview_kind='recording',
                preview_marker_before='old', recording_time_before=age, preview_updated_before=press,
                recording_timestamp_id='sensor.age', doorbell_pressed_at=press,
                as_timestamp=timestamp, now=lambda: now)
            self.assertEqual(result.strip() == 'True', expected)

    def test_recent_recording_passes_without_extra_wait(self):
        self.assertTrue(self.render('2026-10-01T12:00:00Z'))
        self.assertTrue(self.render('2026-10-01T11:59:55Z'))
    def test_old_future_invalid_and_unchanged_recordings_do_not_pass(self):
        for age in ['2026-10-01T11:59:54Z', '2026-10-01T12:00:16Z', 'unavailable', 'unknown']:
            with self.subTest(age=age): self.assertFalse(self.render(age))
        self.assertFalse(self.render('2026-10-01T12:00:00Z', event_id='old'))
    def test_optional_sensor_keeps_previous_behavior(self):
        self.assertTrue(self.render('unavailable', sensor=''))
        self.assertFalse(self.render('unavailable', event_id='old', sensor=''))
    def test_immediate_notification_precedes_wait_and_no_delay_is_added(self):
        actions = BLUEPRINT['actions']
        self.assertEqual(actions[0]['alias'], 'Notify immediately')
        self.assertIn('live_action_title', actions[0]['data']['actions'])
        self.assertIn('wait_template', actions[1])
        self.assertFalse(any('delay' in action for action in actions))

class NotificationDeliveryTests(unittest.TestCase):
    def context(self, language='en', kind='recording', doorbell='event.front', name=''):
        env = NativeEnvironment(undefined=jinja2.StrictUndefined)
        context = dict(notification_language_value=language,
                       doorbell_name_value=name, doorbell_entity_id=doorbell,
                       preview_kind=kind, preview_camera_id='camera.front',
                       viewer_live_camera_id='camera.live', viewer_recording_source_id='camera.clip',
                       live_view_url='/entrance?mode=live',
                       recording_view_url='/entrance?mode=last_recording',
                       now=lambda: datetime(2026, 10, 3, tzinfo=timezone.utc))
        for key in ['notification_tag', 'notification_title', 'live_message',
                    'live_action_title', 'recording_action_title']:
            context[key] = env.from_string(BLUEPRINT['variables'][key]).render(context).strip()
        prep = next(a['variables'] for a in BLUEPRINT['actions']
                    if a.get('alias') == 'Prepare fresh preview notification')
        for key, value in prep.items():
            result = env.from_string(value).render(context)
            context[key] = result.strip() if isinstance(result, str) else result
        return env, context

    def test_both_languages_cover_titles_messages_and_buttons(self):
        expected = {
            'en': ('Someone is at the door', 'Tap to view Live', 'View Live',
                   'Watch latest recording', 'Recording ready', 'New image available'),
            'fr': ('Quelqu’un est à la porte', 'Touchez pour voir le direct', 'Voir le direct',
                   'Voir le dernier enregistrement', 'Enregistrement disponible', 'Nouvelle image disponible'),
            'de': ('Jemand ist an der Tür', 'Tippe, um die Live-Ansicht zu öffnen',
                   'Live ansehen', 'Letzte Aufnahme ansehen', 'Aufnahme verfügbar',
                   'Neues Bild verfügbar'),
        }
        for language, texts in expected.items():
            with self.subTest(language=language):
                _, context = self.context(language)
                for key, expected_text in zip(['notification_title', 'live_message',
                        'live_action_title', 'recording_action_title', 'preview_message'], texts):
                    self.assertEqual(context[key], expected_text)
                for kind in ['snapshot', 'camera']:
                    _, context = self.context(language, kind)
                    self.assertEqual(context['preview_message'], texts[-1])

    def test_only_verified_recordings_get_recording_action(self):
        template = BLUEPRINT['actions'][-1]['data']['actions']
        for language in ['en', 'de']:
            for kind in ['recording', 'snapshot', 'camera']:
                with self.subTest(language=language, kind=kind):
                    env, context = self.context(language, kind)
                    actions = env.from_string(template).render(context)
                    self.assertIsInstance(actions, list)
                    self.assertEqual(len(actions), 2 if kind == 'recording' else 1)
                    self.assertEqual(actions[0]['uri'], context['live_view_url'])
                    if kind == 'recording':
                        self.assertEqual(actions[1]['uri'], context['recording_view_url'])
                        self.assertEqual(actions[1]['title'], context['recording_action_title'])

    def test_optional_sources_and_fragment(self):
        for live, clip in [('', ''), ('camera.live', ''), ('', 'camera.clip'), ('camera.live', 'camera.clip')]:
            env, context = self.context()
            context.update(viewer_live_camera_id=live, viewer_recording_source_id=clip,
                           dashboard_path_value='/entrance?tab=1#door')
            for key in ['view_path', 'view_fragment', 'viewer_url_separator', 'viewer_query', 'live_view_url', 'recording_view_url']:
                context[key] = env.from_string(BLUEPRINT['variables'][key]).render(context).strip()
            context['recording_ready'] = bool(clip)
            for i, count in [(0, int(bool(live))), (-1, int(bool(live))+int(bool(clip)))]:
                actions = env.from_string(BLUEPRINT['actions'][i]['data']['actions']).render(context)
                self.assertEqual(len(actions), count)
                for action in actions:
                    self.assertTrue(action['uri'].endswith('#door'))
                    self.assertIn('?tab=1&ring-view-', action['uri'])
                    self.assertNotIn('=&', action['uri'])

    def test_notification_tap_stays_live_and_tags_match_between_stages(self):
        for action in [BLUEPRINT['actions'][0], BLUEPRINT['actions'][-1]]:
            self.assertEqual(action['data']['url'], '{{ live_view_url }}')
            self.assertEqual(action['data']['clickAction'], '{{ live_view_url }}')
            self.assertEqual(action['data']['tag'], '{{ notification_tag }}')
        _, front = self.context(doorbell='event.front')
        _, back = self.context(doorbell='binary_sensor.back_ding')
        self.assertNotEqual(front['notification_tag'], back['notification_tag'])
        _, renamed = self.context(doorbell='event.front', name=' Haustür ')
        self.assertEqual(front['notification_tag'], renamed['notification_tag'])
        self.assertEqual(renamed['notification_title'], 'Someone is at the door · Haustür')
        _, german = self.context('de', name='Haustür')
        self.assertEqual(german['notification_title'], 'Jemand ist an der Tür · Haustür')

    def test_public_image_url_is_selected_only_after_successful_save(self):
        # Continue on error belongs to the enclosing sequence, so a failed
        # snapshot aborts that sequence before the public URL assignment.
        action = next(a for a in BLUEPRINT['actions']
                      if a.get('alias') == 'Prepare the optional public notification image')
        self.assertTrue(action['continue_on_error'])
        save, select_url = action['then']
        self.assertEqual(save['action'], 'camera.snapshot')
        self.assertNotIn('continue_on_error', save)
        env, context = self.context()
        self.assertTrue(context['notification_image_url'].startswith('/api/camera_proxy/'))
        context.update(notification_image_base_url_value=' https://example.com/ ',
                       notification_image_file_key='camera-front')
        public_url = env.from_string(select_url['variables']['notification_image_url']).render(context)
        self.assertTrue(public_url.startswith('https://example.com/local/ring-view-camera-front.jpg?v='))
        self.assertEqual(BLUEPRINT['actions'][-1]['data']['image'], '{{ notification_image_url }}')

    def test_new_inputs_have_compatible_defaults(self):
        inputs = BLUEPRINT['blueprint']['input']['delivery']['input']
        self.assertEqual(inputs['notification_language']['default'], 'en')
        self.assertEqual(inputs['doorbell_name']['default'], '')

if __name__ == '__main__': unittest.main()

"""Execute the actual blueprint wait template; requires Jinja2 and PyYAML."""
import ast
import hashlib
import operator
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
        self.assertEqual(manifest["homeassistant"], "2026.12.3")
        self.assertEqual(BLUEPRINT["blueprint"]["homeassistant"]["min_version"], manifest["homeassistant"])

    def test_import_links_point_to_bundled_blueprint(self):
        root = Path(__file__).parents[1]
        source = BLUEPRINT["blueprint"]["source_url"]
        self.assertIn("/blob/v0.19.0/blueprints/", source)
        for guide in ("README.md", "docs/notifications.md"):
            self.assertIn(f"blueprint_url={source})", (root / guide).read_text())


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

    def test_retained_press_already_handled_is_ignored(self):
        now = datetime(2026, 10, 1, tzinfo=timezone.utc)
        t = now.timestamp()
        for domain in ['event', 'binary_sensor']:
            for delta in [-4, -1]:
                press = t + delta
                new = SimpleNamespace(entity_id=domain+'.bell',
                    state='on' if domain=='binary_sensor' else str(press),
                    attributes={'lastDing': press}, last_updated=t)
                trigger = SimpleNamespace(platform='state', from_state=SimpleNamespace(
                    state='unavailable', attributes={}), to_state=new)
                result = render(BLUEPRINT['conditions'][0]['value_template'], dict(trigger=trigger,
                    this=SimpleNamespace(attributes={'last_triggered': t-2}), now=lambda:now))
                self.assertEqual(result, delta == -1)


NOW = datetime(2026, 10, 1, 12, 0, 10, tzinfo=timezone.utc)
PRESS = NOW.timestamp() - 10

def render(template, values):
    env = jinja2.Environment(undefined=jinja2.StrictUndefined)
    env.filters['bitwise_and'] = operator.and_
    env.globals.update(as_timestamp=timestamp, now=lambda: NOW,
        sha256=lambda s: hashlib.sha256(s.encode()).hexdigest())
    value = env.from_string(template).render(values).strip()
    try:
        return ast.literal_eval(value)
    except (ValueError, SyntaxError):
        return value

def camera(t, state='idle', **attrs):
    return SimpleNamespace(state=state,attributes=attrs,last_updated=PRESS+t)

def build(old, age=None, **options):
    fields = {k:v.get('default') for section in BLUEPRINT['blueprint']['input'].values()
              for k,v in section['input'].items()}
    fields.update(camera='camera.live', doorbell_event='binary_sensor.ding',
        preview_camera='camera.preview', dashboard_path='/entrance')
    fields.update(options)
    states = States(age, '')
    states.preview = old
    context = dict(states=states,trigger=SimpleNamespace(platform='state',
        to_state=SimpleNamespace(entity_id='binary_sensor.ding',attributes={'lastDing':PRESS*1000},
                                 last_updated=PRESS)))
    for k,v in BLUEPRINT['variables'].items():
        context[k] = fields[v] if v in fields else render(v,context)
    return context

def ready(ctx,new,age=None):
    ctx['states'].preview = new
    ctx['states'].age = age
    return render(WAIT,ctx)

class RecordingFreshnessTests(unittest.TestCase):
    def test_new_press_restarts_pending_preview_without_run_limits(self):
        self.assertEqual(BLUEPRINT['mode'], 'restart')
        self.assertNotIn('max', BLUEPRINT)
        self.assertNotIn('max_exceeded', BLUEPRINT)

    def setUp(self):
        self.old = camera(-120,last_video_id='old',video_url='https://example.test/old')
        self.new = camera(1,last_video_id='new',video_url='https://example.test/new')
    def test_missing_preview_preserves_initial_notification(self):
        ctx = build(None)
        self.assertFalse(ready(ctx,None))
        self.assertEqual(BLUEPRINT['actions'][0]['alias'],'Notify immediately')
        self.assertFalse(any('delay' in action for action in BLUEPRINT['actions']))
        self.assertFalse(render(BLUEPRINT['actions'][1]['value_template'], build(None,preview_camera='')))
    def test_camera_recovers_inside_wait(self):
        for old in [None,camera(0,state='unavailable')]:
            ctx = build(old, PRESS-20,recording_timestamp='sensor.age')
            self.assertFalse(ready(ctx,self.new,PRESS-60))
            self.assertTrue(ready(ctx,self.new,PRESS+1))
            self.assertTrue(ready(build(old),camera(1,timestamp=PRESS+1,type='ding')))
            self.assertFalse(ready(build(old),self.old))
    def test_old_future_invalid_and_unchanged_recordings_do_not_pass(self):
        ctx = build(self.old,PRESS-120,recording_timestamp='sensor.age')
        for age in [PRESS-6,PRESS+16,'unknown','unavailable',None]:
            self.assertFalse(ready(ctx,self.new,age))
        for age in [PRESS-5,PRESS,PRESS+1]:
            self.assertTrue(ready(ctx,self.new,age))
        self.assertFalse(ready(ctx,self.old,PRESS+2))
        self.assertFalse(ready(build(self.old,PRESS-3,recording_timestamp='sensor.age'),self.new,PRESS-3))
    def test_unchanged_id_requires_fresh_timestamp_already_present_before_notification(self):
        for before in [PRESS-100,PRESS-1,PRESS+1]:
            ctx = build(self.new,before,recording_timestamp='sensor.age')
            self.assertEqual(ready(ctx,self.new,PRESS+1),before==PRESS+1)
    def test_clip_id_and_url_must_advance_together(self):
        ctx=build(self.old)
        self.assertFalse(ready(ctx,camera(1,last_video_id='new',video_url='https://example.test/old')))
        self.assertFalse(ready(ctx,camera(1,last_video_id='old',video_url='https://example.test/new')))
        self.assertFalse(ready(ctx,camera(1,last_video_id='new',video_url='')))
        self.assertTrue(ready(ctx,self.new))
    def test_source_attribute_variants(self):
        for url,marker in [('recording_url','event_id'),('recordingUrl','eventId'),('video_url','last_video_id')]:
            ctx=build(camera(-60,**{marker:1,url:'https://example.test/a'}))
            self.assertTrue(ready(ctx,camera(1,**{marker:2,url:'https://example.test/b'})))
        ctx=build(camera(-30,recorded_at=PRESS-30,recording_url='/a'))
        self.assertTrue(ready(ctx,camera(1,recorded_at=PRESS+1,recording_url='/b')))
    def test_snapshot_age_and_unavailable_camera(self):
        for key in ['timestamp','capture_timestamp','captured_at','recorded_at','last_recording_at','recording_timestamp']:
            ctx=build(camera(-600,**{key:PRESS-600}))
            for offset,state,kind,expected in [(-70,'idle','ding',False),(1,'idle','ding',True),
                    (1,'unavailable','ding',False),(1,'idle','motion',False),(20,'idle','ding',False)]:
                self.assertEqual(ready(ctx,camera(1,state,type=kind,**{key:(PRESS+offset)*1000})),expected)
        self.assertFalse(ready(build(camera(-30,entity_picture='/image')),camera(1,entity_picture='/image?new',friendly_name='Renamed')))
    def test_no_false_preview_for_stale_unavailable_camera(self):
        self.assertFalse(ready(build(self.old),camera(1,state='unavailable',timestamp=PRESS+1)))
    def test_immediate_notification_precedes_wait_and_no_delay_is_added(self):
        self.assertEqual(BLUEPRINT['actions'][0]['alias'],'Notify immediately')
        self.assertIn('wait_template', BLUEPRINT['actions'][2])
        self.assertFalse(any('delay' in a for a in BLUEPRINT['actions']))

class NotificationDeliveryTests(unittest.TestCase):
    def context(self, language='en', kind='recording', doorbell='event.front', name=''):
        env = NativeEnvironment(undefined=jinja2.StrictUndefined)
        context = dict(notification_language_value=language,
                       doorbell_name_value=name, doorbell_entity_id=doorbell,
                       preview_camera_id='camera.front',
                       offer_live=True, playback='auto', states={'camera.front': camera(1,video_url='/video') if kind=='recording' else camera(1)},
                       live_view_url='/entrance?mode=live',
                       recording_view_url='/entrance?mode=last_recording',
                       now=lambda: datetime(2026, 10, 3, tzinfo=timezone.utc))
        for key in ['notification_tag', 'notification_title', 'live_message',
                    'live_action_title', 'recording_action_title']:
            context[key] = env.from_string(BLUEPRINT['variables'][key]).render(context).strip()
        prep = next(a['variables'] for a in BLUEPRINT['actions']
                    if a.get('alias') == 'Prepare fresh preview notification')
        for key, value in prep.items():
            context[key] = render(value, context)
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
        for language in ['en', 'de', 'fr']:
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

    def test_actions_and_fragment(self):
        for language in ['en','de','fr']:
            for playback in ['auto','live','recording','both','dashboard']:
                for stream in [0,2]:
                    for recording in [False,True]:
                        attrs = {'supported_features':stream}
                        if recording: attrs.update(last_video_id=1,video_url='/video')
                        ctx=build(camera(1,**attrs),playback_actions=playback,notification_language=language,
                            dashboard_path='/entrance?tab=1&ring-view-card=bad&ring-view-mode=live&ring-view-live-entity=camera.bad#door')
                        live=playback in ['live','both'] or (playback=='auto' and stream==2)
                        watch=recording and playback in ['auto','both','recording']
                        self.assertEqual(ctx['offer_live'],live)
                        for k,v in BLUEPRINT['actions'][3]['variables'].items():ctx[k]=render(v,ctx)
                        for i,count in [(0,int(live)),(-1,int(live)+int(watch))]:
                            actions=render(BLUEPRINT['actions'][i]['data']['actions'],ctx)
                            self.assertEqual(len(actions),count)
                            for a in actions:
                                self.assertTrue(a['uri'].startswith('/entrance?tab=1&ring-view-camera=camera.live&ring-view-mode='))
                                self.assertTrue(a['uri'].endswith('#door'))
                                self.assertEqual(a['uri'].count('ring-view-mode='),1)
                        if not live:
                            self.assertEqual(ctx['live_view_url'],'/entrance?tab=1#door')
                            self.assertEqual(ctx['initial_message'],dict(en='Open dashboard',de='Zum Dashboard',fr='Ouvrir le tableau de bord')[language])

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

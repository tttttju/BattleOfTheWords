"""运行 t2-kit.mjs 后，在 Blender 5.2 后台生成无网格、可直接绑定的动作模板。"""
import bpy
from pathlib import Path

folder = Path('dist-t2').resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
bpy.ops.import_scene.gltf(filepath=str(folder / 'source.glb'))
rig, = [o for o in scene.objects if o.type == 'ARMATURE']
scene.render.fps = 24
rig.name = rig.data.name = 'T2'
for obj in list(scene.objects):
    if obj != rig:
        bpy.data.objects.remove(obj, do_unlink=True)
rig.animation_data_clear()
shared = {'Idle', 'Run', 'Attack', 'Hit', 'Victory', 'Ko'}
for action in list(bpy.data.actions):
    if action.name not in shared:
        bpy.data.actions.remove(action)
    else:
        action.use_fake_user = True
        action.asset_mark()
for bone in rig.pose.bones:
    bone.matrix_basis.identity()
    if bone.name in {'Diadem', 'Armor', 'MantleL', 'MantleR'}:
        bone.scale = (0.001,) * 3
rig.data.display_type = 'STICK'
rig.show_in_front = True
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.data.orphans_purge(do_recursive=True)
bpy.context.preferences.filepaths.save_version = 0
file = str(folder / 'T2.blend')
bpy.ops.wm.save_as_mainfile(filepath=file, compress=True)
bpy.ops.wm.open_mainfile(filepath=file)
rig = bpy.data.objects['T2']
assert len(rig.data.bones) == 24 and len(bpy.data.objects) == 1
assert not bpy.data.meshes and not bpy.data.materials
assert {a.name for a in bpy.data.actions} == shared
for action in bpy.data.actions:
    rig.animation_data_create().action = action
    rig.animation_data.action_slot = action.slots[0]
    start, end = action.frame_range
    assert end > start
    samples = set()
    for frame in range(int(start), int(end)+1):
        bpy.context.scene.frame_set(frame)
        samples.add(tuple(round(x, 5) for b in rig.pose.bones for row in b.matrix for x in row))
    assert len(samples) > 1, action.name
    print(action.name, len(samples), 'poses')

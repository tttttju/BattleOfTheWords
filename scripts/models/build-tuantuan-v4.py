"""团团 v4 构建脚本（Blender 无头运行）：
  Blender -b --factory-startup --python scripts/models/build-tuantuan-v4.py -- <v3.glb> <out.glb>

做四件事：
1. 29 个材质合并为 4 个（Plush / Armor / Gloss / Matte）：原 baseColorFactor 乘进顶点色 COLOR_0，材质只留白底与贴图/法线。
2. 减面到 60k 三角面以内（四舍五入保留权重与顶点色）。
3. 新增第 8 段动作 `Ko`（后仰倒地，末帧保持），补齐 idle/run/attack/hit/win/awaken/ultimate/ko。
4. 导出 GLB（不做压缩；压缩交给 scripts/models/compress-models.mjs 做 quantize + meshopt）。
"""
import bpy, json, math, sys
from mathutils import Matrix, Quaternion, Vector, Euler

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SRC, OUT = argv[0], argv[1]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene
scene.render.fps = 24

# ---------- 原始材质参数（直接从 glTF JSON 读，避免 Blender 导入后的节点近似） ----------
raw = open(SRC, 'rb').read()
gltf = json.loads(raw[20:20 + int.from_bytes(raw[12:16], 'little')])
mat_info = {}
for m in gltf['materials']:
    p = m.get('pbrMetallicRoughness', {})
    mat_info[m['name']] = {
        'color': p.get('baseColorFactor', [1, 1, 1, 1]),
        'metal': p.get('metallicFactor', 1.0),
        'rough': p.get('roughnessFactor', 1.0),
        'tex': 'baseColorTexture' in p,
        'normal': 'normalTexture' in m,
        'double': bool(m.get('doubleSided', False)),
    }

def category(info):
    if info['tex'] and info['normal']:
        return 'Plush'
    if info['metal'] > 0.2 and info['rough'] < 0.4:
        return 'Armor'
    if info['metal'] <= 0.2 and info['rough'] < 0.4:
        return 'Gloss'
    return 'Matte'

mesh_obj = bpy.data.objects['Mesh_0']
arm = bpy.data.objects['Tuantuan']
me = mesh_obj.data
old_mats = [m.name for m in me.materials]
print('[v4] old materials:', len(old_mats))

# ---------- 1. 顶点色乘上 baseColorFactor ----------
src_col = me.color_attributes.get('Color')
if src_col is None:
    raise SystemExit('缺少顶点色 Color')
old_colors = [(d.color[0], d.color[1], d.color[2]) for d in src_col.data]
new_attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
# 每个多边形原材质 → 分组
groups = ['Plush', 'Armor', 'Gloss', 'Matte']
slot_map = []
for name in old_mats:
    slot_map.append(groups.index(category(mat_info[name])))
factors = []
for poly in me.polygons:
    factors.append(mat_info[old_mats[poly.material_index]]['color'])

for poly in me.polygons:
    f = factors[poly.index]
    for li in poly.loop_indices:
        r, g, b = old_colors[li]
        new_attr.data[li].color = (r * f[0], g * f[1], b * f[2], 1.0)
me.color_attributes.active_color = new_attr
me.color_attributes.render_color_index = me.color_attributes.find('Col')

# ---------- 2. 4 个新材质 ----------
img_base = bpy.data.images['Image_0']
img_normal = bpy.data.images['Image_1']

def make_material(name, metal, rough, tex, normal, double=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (1.0, 1.0, 1.0, 1.0)
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = rough
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    if tex:
        teximg = nt.nodes.new('ShaderNodeTexImage')
        teximg.image = img_base
        nt.links.new(teximg.outputs['Color'], bsdf.inputs['Base Color'])
    if normal:
        tn = nt.nodes.new('ShaderNodeTexImage')
        tn.image = img_normal
        tn.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = 0.46
        nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    m.use_backface_culling = not double
    return m

# 先记下每个多边形原来的材质槽（清空材质槽会重置 material_index）
old_idx = [p.material_index for p in me.polygons]
new_mats = [
    make_material('Plush', 0.0, 0.82, True, True, double=True),
    make_material('Armor', 0.55, 0.22, False, False),
    make_material('Gloss', 0.0, 0.22, False, False),
    make_material('Matte', 0.0, 0.82, False, False),
]
me.materials.clear()
for m in new_mats:
    me.materials.append(m)
for p, oi in zip(me.polygons, old_idx):
    p.material_index = slot_map[oi]

# ---------- 3. 减面到 ≤ 59k 三角面 ----------
tris_before = sum(len(p.vertices) - 2 for p in me.polygons)
target_ratio = min(1.0, 59000.0 / max(1, tris_before))
if target_ratio < 0.999:
    mod = mesh_obj.modifiers.new('Decimate', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = target_ratio
    mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = mesh_obj
    mesh_obj.select_set(True)
    bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
    bpy.ops.object.modifier_apply(modifier=mod.name)
me = mesh_obj.data
tris_after = sum(len(p.vertices) - 2 for p in me.polygons)
me.color_attributes.active_color = me.color_attributes['Col']
print('[v4] tris', tris_before, '->', tris_after, 'mats', [m.name for m in me.materials], 'used slots', sorted(set(p.material_index for p in me.polygons)))

# ---------- 4. Ko 动作（后仰倒地并保持） ----------
for pb in arm.pose.bones:
    pb.rotation_mode = 'QUATERNION'
rest_pelvis = arm.data.bones['Pelvis'].matrix_local.copy()  # armature space
rest_shoulder = {n: arm.data.bones[n].matrix_local.copy() for n in ('ShoulderL', 'ShoulderR', 'FootL', 'FootR', 'Head', 'ElbowL', 'ElbowR')}

action = bpy.data.actions.new('Ko')
arm.animation_data.action = action
# 关键帧：帧 → (后仰角度°, 骨盆世界位移)
KEYS = [
    (0, 0.0, (0.0, 0.0, 0.0)),
    (3, -10.0, (0.0, 0.02, -0.02)),
    (9, -55.0, (0.0, 0.06, -0.20)),
    (15, -94.0, (0.0, 0.15, -0.795)),
    (19, -86.0, (0.0, 0.155, -0.76)),
    (24, -90.0, (0.0, 0.15, -0.80)),
]
# 骨骼附加动作：帧15后：双臂外展、双脚放松、头略仰
LIMB_KEYS = {
    'ShoulderL': [(0, (0, 0, 0)), (9, (0, 0.15, 0.25)), (15, (0, 0.2, 0.55)), (24, (0, 0.2, 0.5))],
    'ShoulderR': [(0, (0, 0, 0)), (9, (0, -0.15, -0.25)), (15, (0, -0.2, -0.55)), (24, (0, -0.2, -0.5))],
    'FootL': [(0, (0, 0, 0)), (15, (-0.45, 0, 0)), (24, (-0.4, 0, 0))],
    'FootR': [(0, (0, 0, 0)), (15, (-0.45, 0, 0)), (24, (-0.4, 0, 0))],
    'Head': [(0, (0, 0, 0)), (15, (0.25, 0, 0)), (24, (0.2, 0, 0))],
    'ElbowL': [(0, (0, 0, 0)), (15, (0, 0, 0.25)), (24, (0, 0, 0.2))],
    'ElbowR': [(0, (0, 0, 0)), (15, (0, 0, -0.25)), (24, (0, 0, -0.2))],
}

pelvis = arm.pose.bones['Pelvis']
for frame, deg, delta in KEYS:
    rot = Matrix.Rotation(math.radians(deg), 4, 'X')
    mat = Matrix.Translation(Vector(delta)) @ rot @ rest_pelvis
    pelvis.matrix = mat
    pelvis.keyframe_insert('location', frame=frame)
    pelvis.keyframe_insert('rotation_quaternion', frame=frame)

for name, keys in LIMB_KEYS.items():
    pb = arm.pose.bones[name]
    for frame, (rx, ry, rz) in keys:
        base = rest_shoulder[name].to_quaternion()
        q = base @ Euler((rx, ry, rz), 'XYZ').to_quaternion()
        pb.rotation_quaternion = q @ base.inverted() @ pb.rotation_quaternion  # 在静止朝向上叠加
        # 直接用局部增量更稳妥：pose bone 的 rotation_quaternion 是相对 rest 的局部旋转
        delta_q = Euler((rx, ry, rz), 'XYZ').to_quaternion()
        pb.rotation_quaternion = delta_q
        pb.keyframe_insert('rotation_quaternion', frame=frame)

# 新动作放进独立 NLA 轨道，供 NLA_TRACKS 模式导出
ad = arm.animation_data
track = ad.nla_tracks.new()
track.name = 'Ko'
strip = track.strips.new('Ko', 0, action)
strip.name = 'Ko'
ad.action = None
scene.frame_start = 0
scene.frame_end = 24
for t in ad.nla_tracks:
    for s in t.strips:
        s.mute = False

# 战甲类骨骼静止缩放 0.001（与 v3 一致：没穿战甲时不显示），Awaken / Victory 动作里由动画放大到 1
for name in ('Armor', 'Diadem', 'MantleL', 'MantleR'):
    arm.pose.bones[name].scale = (0.001, 0.001, 0.001)
bpy.context.view_layer.update()

# ---------- 5. 导出 ----------
bpy.ops.object.select_all(action='DESELECT')
mesh_obj.select_set(True)
arm.select_set(True)
bpy.context.view_layer.objects.active = arm

bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    use_selection=True,
    export_apply=False,
    export_yup=True,
    export_skins=True,
    export_morph=False,
    export_animations=True,
    export_animation_mode='NLA_TRACKS',
    export_force_sampling=True,
    export_frame_step=1,
    export_optimize_animation_size=True,
    export_vertex_color='ACTIVE',
    export_all_vertex_colors=False,
    export_image_format='AUTO',
)
print('[v4] exported', OUT)

# ---------- 6. 收尾：战甲节点默认缩放 0.001，且只有 Awaken 片段保留战甲缩放轨道（与 v3 语义一致） ----------
import struct
def patch_gear(path):
    data = open(path, 'rb').read()
    jl = struct.unpack_from('<I', data, 12)[0]
    j = json.loads(data[20:20 + jl])
    rest = data[20 + jl:]
    gear = {i for i, n in enumerate(j['nodes']) if n.get('name') in ('Armor', 'Diadem', 'MantleL', 'MantleR')}
    for i in gear:
        j['nodes'][i]['scale'] = [0.001, 0.001, 0.001]
    for a in j.get('animations', []):
        if a.get('name') == 'Awaken':
            continue
        a['channels'] = [c for c in a['channels'] if not (c['target'].get('node') in gear and c['target'].get('path') == 'scale')]
    jb = json.dumps(j, separators=(',', ':')).encode()
    jb += b' ' * ((4 - len(jb) % 4) % 4)
    out = b'glTF' + struct.pack('<III', 2, 12 + 8 + len(jb) + len(rest), len(jb)) + b'JSON' + jb + rest
    open(path, 'wb').write(out)
patch_gear(OUT)
print('[v4] patched gear channels')

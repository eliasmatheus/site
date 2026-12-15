# The legs of the Start's traveller ("Astronaut" by Jungle Jim, CC BY 4.0, modified), for the
# passage's first person (src/scenes/the-fall/world.ts): the faces weighted mostly on the leg
# bones, welded, the cut under the hips closed, decimated to half, no texture coordinates (the
# leg materials are plain colours), the Mixamo rig kept so the knees can bend.
#
#   /Applications/Blender.app/Contents/MacOS/Blender -b --python scripts/passage-legs.py -- \
#     public/models/passage/legs.glb 0.45
#
# Budget: 350 KiB and 20 000 triangles (0.45 gives about 9 100 and 342 KiB).
import os, sys
import bpy, bmesh
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'public/models/start/traveller.glb')
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
RATIO = float(sys.argv[sys.argv.index('--') + 2])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.name != 'Suit':
        bpy.data.objects.remove(o)
suit = bpy.data.objects['Suit']
groups = {g.index: g.name for g in suit.vertex_groups}
LEG = ('UpLeg', 'Leg', 'Foot', 'Toe')
me = suit.data
legw = [sum(g.weight for g in v.groups if any(k in groups[g.group] for k in LEG)) for v in me.vertices]
bpy.context.view_layer.objects.active = suit
bpy.ops.object.mode_set(mode='EDIT')
bm = bmesh.from_edit_mesh(me)
bm.faces.ensure_lookup_table()
drop = [f for f in bm.faces if sum(legw[v.index] for v in f.verts) / len(f.verts) <= 0.5]
bmesh.ops.delete(bm, geom=drop, context='FACES')
loose = [v for v in bm.verts if not v.link_faces]
bmesh.ops.delete(bm, geom=loose, context='VERTS')
bmesh.update_edit_mesh(me)
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0002)
# Close the cuts under the hips (out of the view, but no hole from any angle).
bpy.ops.mesh.select_all(action='DESELECT')
bpy.ops.mesh.select_non_manifold(extend=False, use_wire=False, use_boundary=True, use_multi_face=False, use_non_contiguous=False, use_verts=False)
bpy.ops.mesh.fill_holes(sides=0)
bpy.ops.object.mode_set(mode='OBJECT')
if RATIO < 1:
    # Keep the borders between materials (the orange band, the straps, the knee pads) out of
    # the decimation: only vertices inside one material may collapse, so no sliver of one
    # colour cuts into another.
    face_mats = {}
    for poly in me.polygons:
        for vi in poly.vertices:
            face_mats.setdefault(vi, set()).add(poly.material_index)
    free = suit.vertex_groups.new(name='decimate_free')
    inside = [vi for vi, ms in face_mats.items() if len(ms) == 1]
    free.add(inside, 1.0, 'REPLACE')
    mod = suit.modifiers.new('decimate', 'DECIMATE')
    mod.ratio = RATIO
    mod.vertex_group = 'decimate_free'
    mod.vertex_group_factor = 1.0
    # The skin is applied after: keep the armature modifier last.
    while suit.modifiers[0].name != 'decimate':
        bpy.ops.object.modifier_move_up(modifier='decimate')
    bpy.ops.object.modifier_apply(modifier='decimate')
# Only the materials the legs use.
used = {p.material_index for p in me.polygons}
for i in reversed(range(len(me.materials))):
    if i not in used:
        suit.active_material_index = i
        bpy.ops.object.material_slot_remove()
if 'decimate_free' in suit.vertex_groups:
    suit.vertex_groups.remove(suit.vertex_groups['decimate_free'])
for uv in list(me.uv_layers):
    me.uv_layers.remove(uv)
tris = sum(len(p.vertices) - 2 for p in me.polygons)
print('LEGS tris', tris, 'verts', len(me.vertices), 'mats', [m.name for m in me.materials])
for img in list(bpy.data.images):
    bpy.data.images.remove(img)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_texcoords=False, export_normals=True, export_animations=False, export_morph=False, export_extras=False, export_cameras=False, export_lights=False, export_skins=True, export_all_influences=False)

// GLB 최적화: 중복 제거, 양자화, meshopt, webp. NODE_PATH 대신 KKN(의존성 폴더)을 쓴다.
// node tools/opt.mjs in.glb out.glb [텍스처 최대크기=1024] [webp 품질=82] [단순화 비율]
import { createRequire } from 'module'; import path from 'path'; import { pathToFileURL } from 'url';
const rq = createRequire(path.join(process.env.KKN || '/tmp/npmt', 'x.js')), im = n => import(pathToFileURL(rq.resolve(n)).href);
const { NodeIO } = await im('@gltf-transform/core'), { ALL_EXTENSIONS } = await im('@gltf-transform/extensions'), F = await im('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = await im('meshoptimizer'), sharp = (await im('sharp')).default;
const [, , a, b, size = 1024, q = 82, simp] = process.argv; await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const d = await io.read(a); const bare = !d.getRoot().listTextures().length; const st = [F.dedup({ propertyTypes: ['Accessor', 'Texture'] }), F.prune({ keepAttributes: bare, keepLeaves: true }), F.weld()]; // 그림 없는 GLB는 재질 이름과 UV를 지킨다
 if (simp) st.push(F.simplify({ simplifier: MeshoptSimplifier, ratio: +simp, error: .004 }));
st.push(F.textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+size, +size], quality: +q, effort: 80 }), F.reorder({ encoder: MeshoptEncoder }), F.quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeWeight: 8 }), F.meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await d.transform(...st); await io.write(b, d); const fs = await import('fs'); console.log(path.basename(b), (fs.statSync(a).size / 1e6).toFixed(2), '->', (fs.statSync(b).size / 1e6).toFixed(2), 'MB');

# Reconnaissance corporelle locale (V0)

Ressources servies par `server.mjs` sous `/vision/` (PC hôte uniquement), depuis `local-vision/`, **hors Git**. Aucun CDN à l'exécution.

## Versions installées le 13/12/2026 (accord de Ludovic)

- **Runtime :** `@mediapipe/tasks-vision@1.2.3`
  - licence Apache-2.0 (champ `license` du `package.json` ; le paquet 1.2.3 ne contient pas de fichier LICENSE) ;
  - archive du registre npm : intégrité sha512 vérifiée, identique au registre (`sha512-sxJyfhbN…WkNeQ==`, 8 798 983 octets).
- **Modèle :** `pose_landmarker_lite.task`
  - source : modèle officiel float16, version 1 (`https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`) ;
  - 5 777 746 octets, md5 identique à celui annoncé par Google (`BKdd33yBGsehpFIyZt19iA==`).

| Fichier (`local-vision/`) | SHA256 |
|---|---|
| `vision_bundle.mjs` | `fb0c02c296f44ce0cc324ba16bd646d8773eb4a7847db4019cc4d0430db7a9b5` |
| `wasm/vision_wasm_internal.js` | `2aa5fd3fdd3d8208cd7587df0bb19fb6925c4ea16a76dd025aedc1f64d6a6309` |
| `wasm/vision_wasm_internal.wasm` | `225bc06c0f51a9cf31fea0e9e0b0243e9e01fb5ef332cc1a7fa6656dbdfdaabf` |
| `wasm/vision_wasm_module_internal.js` | `d29996249490361715c769c6a49b43ad47e6ac9a28a8e8bce8d02b238e897851` |
| `wasm/vision_wasm_module_internal.wasm` | `a269e84b12aefc93c9d6a4d62b01f41e5434a9fa941533bb8e75b1e3d1669e46` |
| `pose_landmarker_lite.task` | `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a` |

## Réinstaller (bash Git, Node 22)

```sh
npm pack @mediapipe/tasks-vision@1.2.3   # vérifier l'intégrité affichée contre `npm view @mediapipe/tasks-vision@1.2.3 dist.integrity`
mkdir x && tar -xzf mediapipe-tasks-vision-1.2.3.tgz -C x
mkdir -p local-vision/wasm && cp x/package/vision_bundle.mjs local-vision/ && cp x/package/wasm/vision_wasm_{internal,module_internal}.* local-vision/wasm/
curl -o local-vision/pose_landmarker_lite.task <URL du modèle ci-dessus>
cd local-vision && sha256sum vision_bundle.mjs wasm/* pose_landmarker_lite.task   # comparer au tableau
```

## Confidentialité

- MediaPipe contient un **journal d'usage** envoyé à Google (`odml.pa.googleapis.com`). La politique de sécurité (CSP) de `/camera` le bloque (C14).
- Aucune image, aucun repère ni aucune vidéo n'est envoyé ou enregistré ; seule une position dans [-1, 1] est transmise au serveur local.

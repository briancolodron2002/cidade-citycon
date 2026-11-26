# Recursos 3D e Texturas Locais — City Tycoon 4D

Esta pasta organiza os pacotes GLB/GLTF, texturas PBR e HDRIs locais do projeto:

- `models/buildings/` — Modelos arquitetônicos GLB/GLTF (casas, prédios, comércios, indústrias, serviços públicos)
- `models/vehicles/` — Veículos otimizados (populares, sedãs, SUVs, motos, ônibus, caminhões, ambulâncias, viaturas)
- `models/characters/` — Personagens humanos com rig e `AnimationClip` (caminhar, parado, trabalhar, conversar)
- `models/vegetation/` — Árvores tropicais, palmeiras, arbustos e gramíneas
- `models/urban/` — Mobiliário urbano (postes, semáforos, pontos de ônibus, bancos, placas)
- `textures/` — Mapas PBR externos (Albedo, Normal, Roughness, AO, KTX2)
- `environment/` — Mapas HDRI equiretangulares (`.hdr` / `.exr`)

## Como integrar modelos externos licenciados

1. Baixe pacotes otimizados com licença compatível (CC0 / CC-BY / MIT) de fontes confiáveis:
   - **Poly Haven** (CC0: texturas PBR, HDRIs e modelos urbanos/vegetação)
   - **Kenney** (CC0: veículos, prédios modulares e props urbanos)
   - **Quaternius** (CC0: personagens animados, árvores e veículos)
   - **Sketchfab** (somente modelos explicitamente sob licença CC0 / CC-BY com atribuição)
2. Coloque o arquivo `.glb` no subdiretório correspondente acima.
3. Registre a entrada em `src/scene/assetPipeline.ts` (`REGISTERED_GLTF_ASSETS`) com licença e autor.

Enquanto nenhum `.glb` externo estiver registrado localmente, o motor utiliza automaticamente o sistema procedural PBR multi-componentes em `src/scene/` sem gerar erros 404.

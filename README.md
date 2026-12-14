# Estudos 3D: pé e dragão

Dois experimentos visuais de Gilberto Prado com Blender, Three.js e WebGL.

- **[Carvão e carmim](dragao/)**: busto de dragão com pálpebras, mandíbula, língua e sopro de fogo. Inclui o modelo 3D, closes e o código do visualizador. O GLB é remontado sem perda a partir de quatro arquivos e pode ser baixado na página.
- **[Sob a pele](pe/)**: estudo interativo de textura e luz, com rotação e zoom. O efeito visual é fictício e não é uma demonstração médica.

## Rodar localmente

Na raiz do repositório, execute `python3 -m http.server 8000` e abra `http://localhost:8000`. Não é preciso instalar dependências para abrir as versões prontas. O pé já inclui os recursos no próprio HTML. O dragão usa WebGL 2 quando disponível e mantém uma visualização alternativa em imagens.

## Créditos

A escultura-base do dragão é [Dragon Head, da Grab3D](https://grab3d.com/models/creatures/dragon-head/), distribuída sob CC0. As referências de licença do Three.js estão em [three-license.txt](three-license.txt). A licença da escultura-base não se estende automaticamente ao restante do repositório.

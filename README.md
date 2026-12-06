# Mini Skylines

**Mini Skylines** é um jogo 3D de construção e gerenciamento de cidades no navegador, inspirado em *Cities: Skylines*, com visual low-poly realista 100% procedural. O objetivo é planejar estradas e pontes, zonear áreas residenciais, comerciais e industriais, fornecer energia, água e serviços públicos, equilibrar o orçamento municipal, esculpir o relevo e até dirigir pela própria cidade.

**Jogue online:** https://vinifreitaspaulino.github.io/MiniSkylines/

## Sobre o Trabalho

Trabalho prático da disciplina de **Engenharia de Prompts Aplicada à Inteligência Artificial**, do curso de **Ciência da Computação** da **Uniube**. O projeto foi desenvolvido no **Google Antigravity** para aplicar técnicas de Engenharia de Prompt na criação, correção e evolução iterativa de uma aplicação funcional com auxílio de IA.

## Como Jogar

Acesse diretamente em https://vinifreitaspaulino.github.io/MiniSkylines/ (ou abra `index.html` localmente no navegador). O mapa inicia com **$100.000**: construa estradas, pinte zonas **RCI** nas laterais, conecte **Energia & Água**, adicione **Serviços**, acompanhe o **Orçamento** clicando no tesouro e use **Paisagismo**, **Novo Mapa** ou **Cidade Exemplo** quando quiser.

- **Mouse:** botão esquerdo constrói/pinta/esculpe; botão direito arrasta para girar a câmera (clique rápido cancela/fecha); botão do meio move o mapa; scroll dá zoom.
- **Celular / Toque:** 1 dedo move o mapa (ou constrói/pinta com ferramenta ativa); 2 dedos dão zoom (pinça), movem e giram; 3 dedos arrastando para cima/baixo alteram a perspectiva da câmera.
- **Teclado:** `WASD`/Setas movem a câmera (`Shift` acelera), `Q`/`E` giram, `Home` centraliza, `Espaço` pausa, `1`/`2`/`3` mudam a velocidade, `G` alterna a grade e `Esc` cancela/sai.
- **Atalhos de ferramentas:** `R` Estradas (`C` alterna Reta/Curva), `Z` Zoneamento, `T` Paisagismo, `B` Demolir, `P` Modo Foto (salva PNG em HD) e `F` Modo Dirigir.
- **Modo Dirigir (`F`):** `WASD`/Setas (ou botões táteis no celular) dirigem, `Shift` ativa turbo, `Espaço` freio de mão, `C` alterna câmera (3ª Pessoa/Capô), `V` troca a cor do carro, `R` volta à estrada e `Esc` sai.

## Capturas de Tela

![Vista aérea de uma cidade desenvolvida com pontes, torres comerciais e zona industrial](assets/cidade-aerea.png)
*Vista aérea de uma cidade com mais de 15 mil habitantes, pontes cruzando o rio, torres comerciais e distrito industrial.*

![Detalhe urbano com estradas curvas, ponte com tráfego, parque urbano e prédios RCI](assets/detalhe-urbano.png)
*Detalhe da cidade mostrando estradas curvas, cruzamentos, ponte com tráfego vivo, parque urbano, torre de água e parque solar.*

![Modo Dirigir em terceira pessoa pelas ruas da cidade com velocímetro](assets/modo-dirigir.png)
*Modo Dirigir em 3ª pessoa circulando pelas ruas e cruzamentos da cidade com velocímetro e HUD dedicado.*

![Mapa procedural ao amanhecer com cordilheira montanhosa e rio cortando o vale](assets/amanhecer-montanhas.png)
*Geração procedural ao amanhecer com cordilheira montanhosa, rio contínuo e iluminação dinâmica.*

![Mapa procedural no arquétipo Baía e Ilha Fluvial pronto para construir](assets/baia-ilha-fluvial.png)
*Mapa procedural virgem no arquétipo Baía & Ilha Fluvial com distribuição natural de vegetação e margens.*

## Prompts Utilizados

### 1. Cenário 3D inicial, shaders, câmera e HUD
> Quero criar uma versão mini e 3D inspirada em Cities: Skylines II chamada MiniSkylines, rodando direto no navegador usando apenas HTML, CSS e JavaScript puros (utilize Three.js via CDN para renderizar o 3D, sem React, Tailwind ou ferramentas de build).

**Resultado:** gerou a base 3D completa do jogo com terreno fluvial, shaders GLSL customizados (céu, terreno e água), vegetação procedural, câmera estilo construtor de cidades e HUD translúcido.

### 2. Bordas do terreno e otimização de GPU
> Primeiro conserte que nas bordas é possivel ver abaixo do terreno, como se não houvesse paredes na berada dos montes. Além disso também estou achando muito pesado, consome 75% da GPU, vamos resolver isso primeiro.

**Resultado:** selou as 4 bordas do mapa com paredes geológicas e otimizou a renderização e as sombras, reduzindo drasticamente o consumo de GPU.

### 3. Estradas, pontes automáticas, tráfego vivo e demolição
> Agora implemente a ferramenta de Estradas no MiniSkylines mantendo a estética low-poly realista e 100% procedural:
>
> 1. Estradas puxadas com o mouse:
>    - Clique inicial e arraste com prévia translúcida até o segundo clique para construir, descontando do orçamento.
>    - Gere texturas procedurais via Canvas para o asfalto com granulação sutil, faixas pintadas, calçadas elevadas com meio-fio e conexão automática de curvas e cruzamentos.
> 2. Pontes automáticas sobre o rio:
>    - Ao cruzar o rio, transforme o trecho automaticamente em uma ponte 3D realista com pilares de concreto na água, guard-rails laterais e iluminação.
> 3. Tráfego vivo:
>    - Crie assets procedurais de veículos low-poly realistas (sedãs, SUVs, vans e caminhões pequenos em cores sóbrias) com vidros reflexivos e rodas, circulando suavemente pelas faixas e pontes.
> 4. Ferramenta Demolir para remover estradas e pontes.

**Resultado:** implementou a construção de vias com prévia 3D, pontes automáticas sobre a água, tráfego procedural de veículos e a ferramenta Demolir.

### 4. Correções de estradas, interseções, tráfego e rodovias
> Existem alguns bugs, ruas que nao se adequam totalmente ao terreno, bugs nas intersecções, carros que continuam passando por estradas destruidas, e a rodovia expressa qu enao muda nada em relacao a avenida de 4 faixas. Inclua alguns requisitos para constução de estradas, não pode ser curta de mais e o lugar nao pode ser tao ingrime tambem. Fora isso creio que está tudo muito bom.

**Resultado:** corrigiu bugs nas interseções, eliminou veículos em vias demolidas, diferenciou visualmente a Rodovia Expressa e adicionou validações de comprimento mínimo e inclinação máxima.

### 5. Zoneamento RCI e edifícios procedurais
> Implemente o sistema de Zoneamento RCI encaixado nas laterais das estradas, gerando todos os edifícios proceduralmente em estilo low-poly realista: 1. Exiba lotes encaixados ao lado das estradas (exceto pontes) para pintar Residencial (verde), Comercial (azul) e Industrial (amarelo). 2. Crie um gerador procedural de edifícios realistas com variações de altura, fachadas, telhados, sacadas, janelas reflexivas e detalhes no topo (casas que evoluem para prédios residenciais, lojas que evoluem para torres comerciais e galpões/fábricas industriais). 3. Os prédios devem surgir e evoluir automaticamente conforme a demanda RCI e a velocidade do jogo.

**Resultado:** adicionou o sistema de lotes laterais e o gerador procedural de edifícios RCI com crescimento e evolução em 3 níveis guiados pela demanda.

### 6. Janelas R3, transição de vias e terraplenagem em encostas
> Há um bug nas janelas das constuções residenciais de nivel 3. Além disso não há transições de uma rua simples para avenida em linha reta, ela simplesmente passa de um modelo para o outro. Além disso quero construir em locais com mais inclinação no terreno, então permita construir ruas e predios nessas localidades, e permita que a rua planifique em parte o terreno próximo, se isso for simples de ser feito. Ainda percebo algumas dificuldades em como as ruas encaram o relevo, embora melhorou consideravelmente.

**Resultado:** corrigiu o bug visual do residencial nível 3, criou transições cônicas entre tipos de rua e ativou a planificação automática do terreno sob estradas em encostas.

### 7. Terreno invadindo a pista (1ª iteração)
> Esse tipo de bug ainda acontece. O terreno que passa dentro da pista.

**Resultado:** ajustou a terraplenagem para amostrar toda a largura da via em encostas e alinhar o leito ao relevo.

### 8. Terreno invadindo a pista (2ª iteração)
> Não consertou, isso ainda acontece.

**Resultado:** refinou o recorte de altura do terreno sob pistas e cruzamentos para eliminar invasões de terra no asfalto sem soterrar vias vizinhas.

### 9. Energia & Água, Serviços Públicos e Orçamento
> Vamos implementar os sistemas de infraestrutura, serviços públicos e economia da cidade: 1. Energia e Água: adicione Turbina Eólica, Torre de Água e Subestação/Estação de Bombeamento na beira das estradas, com condução automática pela rede viária, sobreposição de alcance no chão e ícones flutuantes de alerta quando faltar recurso. 2. Serviços Públicos: adicione Clínica Médica, Delegacia de Polícia e Parque Urbano com raio de cobertura verde que aumenta a satisfação e evolução dos prédios. 3. Orçamento e Economia: custo de implantação, manutenção periódica, impostos RCI e painel compacto ao clicar no dinheiro mostrando receitas, despesas e saldo líquido por minuto.

**Resultado:** implementou a rede de energia e água conduzida pelas estradas, alertas flutuantes, serviços públicos com área de cobertura e painel clicável de orçamento.

### 10 em diante — Evoluções, novos recursos e correções finais
Nos prompts seguintes, o projeto foi refinado e expandido iterativamente com: ciclo dinâmico de **Dia, Pôr do Sol e Noite** (com janelas iluminadas, postes e faróis), **Modo Foto** em PNG HD e **Cidade Exemplo**; ampliação para **27 arquétipos de edifícios RCI**, novas usinas de energia (Solar, Termelétrica e Geotérmica) e correções visuais na Delegacia e no prédio Industrial nível 3; **mapa 2x maior (640 × 640m)** com início virgem e aba **Paisagismo** (ferramentas de relevo e pincéis de árvores/pedras); geração procedural determinística por **Seed** com **5 arquétipos geográficos** (Vale Sinuoso, Região dos Lagos, Costa & Mar, Cordilheira Alpina e Baía & Ilha Fluvial); construção de **estradas em curva** (curva Bézier com pontes curvas); **Modo Dirigir** estilo console em 3ª pessoa e câmera no capô; salvamento otimizado por **delta de relevo e vegetação** no `localStorage`; orçamento inicial ajustado para **$100.000**; além de correções de bugs no bloqueio de controles pelo modal oculto e na junção visual das águas no shader.

## Autor

Vinicius de Freitas Paulino

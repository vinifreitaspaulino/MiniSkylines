# Mini Skylines

**Mini Skylines** é um jogo 3D de construção e gerenciamento de cidades no navegador, inspirado em *Cities: Skylines*, com visual low-poly realista 100% procedural. O objetivo é planejar estradas e pontes, zonear áreas residenciais, comerciais e industriais, fornecer energia, água e serviços públicos, equilibrar o orçamento municipal, esculpir o relevo e até dirigir pela própria cidade.

**Jogue online:** https://vinifreitaspaulino.github.io/MiniSkylines/

## Sobre o Trabalho

Trabalho prático da disciplina de **Engenharia de Prompts Aplicada à Inteligência Artificial**, do curso de **Ciência da Computação** da **Uniube**. O projeto foi desenvolvido no **Google Antigravity** para aplicar técnicas de Engenharia de Prompt na criação, correção e evolução iterativa de uma aplicação funcional com auxílio de IA.

## Como Jogar

Acesse diretamente em https://vinifreitaspaulino.github.io/MiniSkylines/ (ou abra `index.html` localmente no navegador). No primeiro acesso, o jogo inicia no **Modo Desempenho** e exibe um pop-up para você escolher entre **Modo Desempenho** ou **Modo Qualidade** (a escolha fica salva automaticamente). O mapa inicia com **$100.000**: construa estradas, pinte zonas **RCI** nas laterais, posicione usinas de **Energia & Água** junto às ruas (elas abastecem apenas a área dentro do seu **raio/círculo de alcance**, já que **a rua não leva energia nem água** para fora desse círculo), adicione **Serviços**, acompanhe o **Orçamento** clicando no tesouro e use **Paisagismo**, **Novo Mapa** ou **Cidade Exemplo** (começa com **$50.000** após confirmação) quando quiser.

- **Mouse:** botão esquerdo constrói/pinta/esculpe; botão direito arrasta para girar a câmera (clique rápido cancela/fecha); botão do meio move o mapa; scroll dá zoom.
- **Celular / Toque:** 1 dedo move o mapa (ou constrói/pinta com ferramenta ativa); 2 dedos dão zoom (pinça) e giram a câmera; 2 dedos arrastando juntos para cima/baixo inclinam a perspectiva (estilo Google Earth).
- **Teclado:** `WASD`/Setas movem a câmera (`Shift` acelera), `Q`/`E` giram, `Home` centraliza, `Espaço` pausa, `1`/`2`/`3` mudam a velocidade, `G` alterna a grade, `M` silencia o som, `H` abre o tutorial, botão de **Tela Cheia** ao lado do GitHub e `Esc` cancela/sai.
- **Atalhos de ferramentas:** `R` Estradas (`C` alterna Reta/Curva), `Z` Zoneamento, `T` Paisagismo, `B` Demolir, `P` Modo Foto (salva PNG em HD) e `F` Modo Pilotar.
- **Modo Pilotar (`F`):** `WASD`/Setas (ou botões táteis no celular) pilotam, `Tab` alterna entre os **5 veículos** (*Sedan*, *Off-Road 4x4*, *Esportivo*, *Avião* e *Barco*), `Shift` ativa turbo (ou sobe no Avião), `Espaço` freio de mão (ou desce no Avião), `Q`/`E` fazem rolamentos 360° no Avião, `C` alterna câmera (3ª Pessoa/Cabine), `V` troca a cor, `E`/`H` buzinam, `R` reposiciona e `Esc` sai.
- **Controle de Xbox (Gamepad API Nativa — Modo Híbrido):**
  - **Construção e Câmera:** `Analógico Esquerdo (LS)` move o mapa, `Analógico Direito (RS)` gira/inclina a câmera, `LT`/`RT` controlam o zoom, `A` confirma/constrói/pinta sob a mira central, `B` cancela/volta, `X` alterna Demolir, `Y` abre/fecha o menu de construção, `LB`/`RB` trocam de categoria, `D-Pad ◀▶` seleciona ferramentas, `D-Pad ▲▼` alterna traçado/pincel/velocidade, `Menu` navega pela barra superior (incluindo Dirigir, Foto, Grade, Desempenho, Som, Tutorial e Tela Cheia), `View` abre Novo Mapa, `L3` alterna grade e `R3` centraliza a câmera. A mira central e os ícones de botões do Xbox aparecem automaticamente ao usar o controle e somem ao voltar para o mouse/teclado.
  - **No Modo Pilotar:** `RT` acelera, `LT` freio/ré, `LS` vira (e no Avião, `LS ↑/↓` controla subida e descida), `RS` gira a câmera, `A` turbo, `X` freio de mão, `D-Pad ▲/▼` faz rolamentos 360° no Avião, `D-Pad ◀/▶` troca de veículo, `Y` troca câmera, `RB` troca cor, `LB` reposiciona, `R3` buzina e `B` sai.

## Mecânicas Atuais

- **Mapas Procedurais por Seed & 3 Tamanhos (`1x`, `2x` e `4x`):** 5 arquétipos geográficos (*Vale Sinuoso*, *Região dos Lagos*, *Costa & Mar*, *Cordilheira Alpina* e *Baía & Ilha Fluvial*) em **Padrão (`1x` — 640 × 640 m)**, **Grande (`2x` — 1280 × 1280 m)** e **Gigante (`4x` — 2560 × 2560 m)**, com seeds dedicadas por escala (`2X` e `4X`), maior variação de lagos e cordilheiras, malha de água alinhada 1:1 ao relevo e ciclo dinâmico de 24h (Dia, Amanhecer, Pôr do Sol e Noite).
- **Estradas, Curvas, Cruzamentos e Pontes:** vias retas e em curva Bézier (`C`), validação de inclinação e ângulo mínimo de 48° nos cruzamentos, quinas arredondadas com faixas de pedestres, pontes 3D automáticas sobre a água e tráfego vivo.
- **Zoneamento RCI & Evolução:** lotes laterais Residenciais, Comerciais e Industriais com 27 arquétipos de edifícios que surgem e evoluem até o Nível 3 conforme demanda, infraestrutura e serviços, agrupados em malhas globais para alto desempenho.
- **Infraestrutura, Serviços & Economia:** energia (Eólica, Subestação, Parque Solar, Termelétrica e Geotérmica) e água (Torre de Água e Estação de Bombeamento) devem ser posicionadas junto a uma rua e abastecem apenas a área dentro do seu **raio/círculo de cobertura** (as ruas em si não conduzem energia nem água para fora desse raio); Clínica, Delegacia e Parque Urbano com raio de cobertura, além de painel financeiro detalhado ao clicar no Tesouro.
- **Paisagismo & Relevo:** ferramentas de edição de terreno (Elevar, Rebaixar com água automática, Nivelar e Suavizar) e pincéis de árvores, pedras e arbustos.
- **5 Veículos Pilotáveis no Modo Pilotar (`F`):**
  - **Sedan:** carro urbano equilibrado com câmbio de 3 marchas.
  - **Off-Road 4x4:** jipe elevado com rodas grandes, rack de teto e estepe traseiro — mantém alta velocidade na terra/grama (~140 km/h, ~166 km/h no turbo) com 3 marchas.
  - **Esportivo:** perfil baixo com aerofólio GT — aceleração progressiva e velocidade máxima de até **300 km/h** no asfalto com câmbio de **4 marchas**.
  - **Avião Monomotor:** voo livre com hélice giratória, subida/descida, **rolamentos 360°** (*barrel roll*), velocidade mínima em voo e colisão com terreno/água.
  - **Barco / Lancha:** casco em V com rastro de espuma — nasce automaticamente na água mais próxima e funciona exclusivamente na água.
- **Múltiplos Saves, Renomeação & Cidade Exemplo:** salve e gerencie várias cidades no `localStorage` com data/hora, renomeação, preservação do tamanho do mapa (`1x`/`2x`/`4x`, mantendo compatibilidade total com saves antigos em `1x`), delta otimizado de relevo/vegetação, tela de loading e Cidade Exemplo adaptativa a todos os arquétipos (com confirmação e orçamento inicial de `$50.000`).
- **Áudio Procedural (Web Audio API):** ambiência dinâmica (vento, água, pássaros de dia, grilos à noite e murmúrio urbano) e efeitos sonoros para construção, evolução, UI, saves e **sons dedicados por veículo** (troca de 3 ou 4 marchas com corte de giro, ronco V6/diesel + cascalho no Off-Road, estouro esportivo nas trocas do Esportivo, hélice + vento no Avião, motor de popa + espuma d'água no Barco e buzinas distintas).
- **Modo Foto, Desempenho, Tela Cheia, Xbox & Mobile:** captura PNG em HD (`P`), escolha inicial salva entre **Modo Desempenho** (32 FPS, sem sombras, menor carga na GPU/CPU) e **Modo Qualidade** (60 FPS + sombras), botão de **Tela Cheia**, suporte nativo a **controle de Xbox** (Gamepad API), tutorial integrado (`H`), link para o GitHub e HUD responsivo para celular com gestos estilo Google Earth e controles táteis multi-toque.

## Capturas de Tela

![Vista aérea de uma cidade desenvolvida com pontes, torres comerciais e zona industrial](assets/cidade-aerea.png)
*Vista aérea de uma cidade com mais de 15 mil habitantes, pontes cruzando o rio, torres comerciais e distrito industrial.*

![Detalhe urbano com estradas curvas, ponte com tráfego, parque urbano e prédios RCI](assets/detalhe-urbano.png)
*Detalhe da cidade mostrando estradas curvas, cruzamentos, ponte com tráfego vivo, parque urbano, torre de água e parque solar.*

![Mapa Gigante 4x com seed dedicada AMAZONIA-4X3957](assets/mapa-gigante-4x.jpg)
*Novo tamanho de mapa Gigante (`4x` — 2560 × 2560 m) com seed exclusiva (`AMAZONIA-4X3957`), rio amplo, lagos e cordilheiras.*

![Modo Controle Xbox com mira central e badges dinâmicos na interface](assets/controle-xbox.jpg)
*Suporte nativo à Gamepad API (Xbox) com mira central para construção e badges visuais dinâmicos no HUD.*

![Versão responsiva para celular construindo estrada com grade topográfica](assets/versao-celular.jpg)
*Versão mobile responsiva com HUD compacto, barra de horário no topo e controles por toque.*

![Modo Dirigir em terceira pessoa com Sedan pelas ruas da cidade](assets/modo-dirigir.png)
*Modo Pilotar em 3ª pessoa com o Sedan circulando pelas ruas e cruzamentos da cidade.*

![Jipe Off-Road 4x4 subindo morros fora da estrada](assets/veiculo-offroad.jpg)
*Jipe Off-Road 4x4 explorando colinas fora da estrada em alta velocidade na terra.*

![Carro Esportivo atravessando ponte sobre o rio](assets/veiculo-esportivo.jpg)
*Carro Esportivo com aerofólio GT e câmbio de 4 marchas atravessando a ponte sobre o rio.*

![Avião monomotor sobrevoando o centro da cidade](assets/veiculo-aviao.jpg)
*Avião monomotor sobrevoando o skyline da cidade com controle de altitude e rolamentos 360°.*

![Barco navegando no rio ao pôr do sol com rastro na água](assets/veiculo-barco.jpg)
*Barco / Lancha navegando exclusivamente na água ao pôr do sol com rastro de espuma.*

![Mapa procedural ao amanhecer com cordilheira montanhosa e rio cortando o vale](assets/amanhecer-montanhas.png)
*Geração procedural ao amanhecer com cordilheira montanhosa, rio contínuo e iluminação dinâmica.*

![Mapa procedural no arquétipo Baía e Ilha Fluvial pronto para construir](assets/baia-ilha-fluvial.png)
*Mapa procedural virgem no arquétipo Baía & Ilha Fluvial com distribuição natural de vegetação e margens.*

## Prompts Utilizados

### 1. Cenário 3D inicial, shaders, câmera e HUD
> Quero criar uma versão mini em 3D, inspirada em Cities: Skylines II, chamada MiniSkylines, rodando direto no navegador usando apenas HTML, CSS e JavaScript puros (utilize Three.js via CDN para renderizar o 3D, sem React, Tailwind ou ferramentas de build).

**Resultado:** gerou a base 3D completa do jogo com terreno fluvial, shaders GLSL customizados (céu, terreno e água), vegetação procedural, câmera estilo construtor de cidades e HUD translúcido.

### 2. Bordas do terreno e otimização de GPU
> Primeiro, corrija o problema nas bordas, onde é possível ver abaixo do terreno, como se não houvesse paredes na beirada dos montes. Além disso, também estou achando muito pesado: consome 75% da GPU. Vamos resolver isso primeiro.

**Resultado:** selou as 4 bordas do mapa com paredes geológicas e otimizou a renderização e as sombras, reduzindo drasticamente o consumo de GPU.

### 3. Estradas, pontes automáticas, tráfego vivo e demolição
> Agora, implemente a ferramenta de Estradas no MiniSkylines, mantendo a estética low-poly realista e 100% procedural:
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
> Existem alguns bugs: ruas que não se adequam totalmente ao terreno, bugs nas interseções, carros que continuam passando por estradas destruídas e a rodovia expressa, que não muda nada em relação à avenida de 4 faixas. Inclua alguns requisitos para a construção de estradas: a via não pode ser curta demais e o lugar também não pode ser tão íngreme. Fora isso, creio que está tudo muito bom.

**Resultado:** corrigiu bugs nas interseções, eliminou veículos em vias demolidas, diferenciou visualmente a Rodovia Expressa e adicionou validações de comprimento mínimo e inclinação máxima.

### 5. Zoneamento RCI e edifícios procedurais
> Implemente o sistema de Zoneamento RCI encaixado nas laterais das estradas, gerando todos os edifícios proceduralmente em estilo low-poly realista: 1. Exiba lotes encaixados ao lado das estradas (exceto pontes) para pintar Residencial (verde), Comercial (azul) e Industrial (amarelo). 2. Crie um gerador procedural de edifícios realistas com variações de altura, fachadas, telhados, sacadas, janelas reflexivas e detalhes no topo (casas que evoluem para prédios residenciais, lojas que evoluem para torres comerciais e galpões/fábricas industriais). 3. Os prédios devem surgir e evoluir automaticamente conforme a demanda RCI e a velocidade do jogo.

**Resultado:** adicionou o sistema de lotes laterais e o gerador procedural de edifícios RCI com crescimento e evolução em 3 níveis guiados pela demanda.

### 6. Janelas R3, transição de vias e terraplenagem em encostas
> Há um bug nas janelas das construções residenciais de nível 3. Além disso, não há transição de uma rua simples para uma avenida em linha reta: ela simplesmente passa de um modelo para o outro. Também quero construir em locais com mais inclinação no terreno; portanto, permita construir ruas e prédios nessas áreas e permita que a rua planifique em parte o terreno próximo, se isso for simples de ser feito. Ainda percebo algumas dificuldades na forma como as ruas encaram o relevo, embora tenha melhorado consideravelmente.

**Resultado:** corrigiu o bug visual do residencial nível 3, criou transições cônicas entre tipos de rua e ativou a planificação automática do terreno sob estradas em encostas.

### 7. Terreno invadindo a pista (1ª iteração)
> Esse tipo de bug ainda acontece: o terreno passa por dentro da pista.

**Resultado:** ajustou a terraplenagem para amostrar toda a largura da via em encostas e alinhar o leito ao relevo.

### 8. Terreno invadindo a pista (2ª iteração)
> Não consertou; isso ainda acontece.

**Resultado:** refinou o recorte de altura do terreno sob pistas e cruzamentos para eliminar invasões de terra no asfalto sem soterrar vias vizinhas.

### 9. Energia & Água, Serviços Públicos e Orçamento
> Vamos implementar os sistemas de infraestrutura, serviços públicos e economia da cidade: 1. Energia e Água: adicione Turbina Eólica, Torre de Água e Subestação/Estação de Bombeamento na beira das estradas, com condução automática pela rede viária, sobreposição de alcance no chão e ícones flutuantes de alerta quando faltar recurso. 2. Serviços Públicos: adicione Clínica Médica, Delegacia de Polícia e Parque Urbano com raio de cobertura verde que aumenta a satisfação e a evolução dos prédios. 3. Orçamento e Economia: custo de implantação, manutenção periódica, impostos RCI e painel compacto ao clicar no dinheiro, mostrando receitas, despesas e saldo líquido por minuto.

**Resultado:** implementou a rede de energia e água conduzida pelas estradas, alertas flutuantes, serviços públicos com área de cobertura e painel clicável de orçamento.

### 10 em diante — Evoluções, novos recursos e correções finais
Nos prompts seguintes, o projeto foi refinado e expandido iterativamente com: ciclo dinâmico de **Dia, Pôr do Sol e Noite** (com janelas iluminadas, postes e faróis), **Modo Foto** em PNG HD e **Cidade Exemplo** adaptativa a todos os 5 arquétipos (com confirmação e orçamento de `$50.000`); ampliação para **27 arquétipos de edifícios RCI**, novas usinas de energia (Solar, Termelétrica e Geotérmica) e correções visuais na Delegacia e no prédio Industrial nível 3; **mapa 2x maior (640 × 640m)** com início virgem e aba **Paisagismo** (ferramentas de relevo e pincéis de árvores/pedras); geração procedural determinística por **Seed** com **5 arquétipos geográficos**; construção de **estradas em curva** (curva Bézier com pontes curvas) e limite de ângulo (48°) para cruzamentos limpos; **Modo Dirigir** estilo console em 3ª pessoa e câmera no capô (com correções no para-brisa, vidros e grade dianteira); sistema de **múltiplos saves** com renomeação, data/hora, delta de relevo/vegetação e tela de loading; **versão responsiva para celular** com gestos de 1, 2 e 3 dedos, menu recolhível e controles táteis; **motor de áudio procedural** completo via Web Audio API; **Modo Desempenho** (batching global de prédios, 32 FPS e LOD); **tutorial integrado** e botão de acesso ao GitHub; além de correções de bugs no bloqueio de controles, junção das águas e exibição da população em saves pausados.

## Autor

Vinicius de Freitas Paulino

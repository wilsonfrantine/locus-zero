# 00 — Visão do Produto e Design System ("BioRender Vivo")

## 1. Visão Geral
Aplicação web educativa interativa em formato de *Escape Room Intracelular* para ensino e avaliação de **Controle de Expressão Gênica** (nível graduação em Genética Molecular). O aluno atua dentro da célula manipulando diretamente moléculas, enzimas e sinais ambientais para resolver crises celulares, aprendendo os mecanismos por experimentação visual direta, sem aulas expositivas prévias.

## 2. Princípios Visuais (Estética BioRender Minimalista)
- **Imersão Intracelular:** A viewport inteira representa o interior da célula (citoplasma bacteriano ou núcleo eucariótico). Evitar aparência de "dashboard corporativo" ou "quiz escolar".
- **100% Vetorial (SVG + CSS):** Todas as moléculas, fitas de DNA, receptores e organelas de fundo devem ser construídos em SVG limpo e geométrico. Não usar imagens rasterizadas (PNG/JPG) ou engines 3D (WebGL).
- **Geometria Funcional (Chave-Fechadura):** As formas devem comunicar a biologia sem depender de texto.
  - Sítios de ligação no DNA (Promotor, Operador, Enhancer) devem ter reentrâncias geométricas distintas.
  - Proteínas ligantes (Repressor, CAP, Fatores de Transcrição) devem ter saliências que encaixam visualmente nesses sítios.
  - Mudanças alostéricas devem alterar visivelmente a silhueta do SVG (via transição de `path` ou rotação/deformação de subunidades).
- **Profundidade em 3 Camadas:**
  1. *Fundo (z-index: 1):* Textura citoplasmática/nuclear orgânica muito sutil (granulação e filamentos discretos com baixa opacidade sobre gradiente suave, evitando "holofotes" ou bolhas de degradê chamativas).
  2. *Célula (z-index: 10):* Fita de DNA em dupla hélice vetorial minimalista (que se abre sutilmente nos sítios regulatórios e blocos gênicos), membrana celular em arco de borda a borda (`x=0` a `x=1200`, quando aplicável) e moléculas interativas com sombras sutis (`drop-shadow`).
  3. *HUD Minimalista (z-index: 20):* Barra superior dando protagonismo ao medidor fisiológico principal da célula (ex.: Glicose + Homeostase + indicador do desafio quando ativo) e ao botão discreto do **Notebook** (com abas internas de Fichas e Pistas). No centro inferior da célula fica a barra unificada e compacta de **Status + Foco Atual**, mantendo o palco livre de distrações. Em telas baixas (`max-height: 500px`), o HUD e a barra inferior se compactam para maximizar a área da Célula.
- **Briefing Narrativo Inicial & Feedback Discreto:**
  - Cada nível pode apresentar um card de briefing narrativo curto (1–2 passos) antes de liberar o palco (ex.: botão "Entrar na Célula"), substituindo caixas fixas grandes sobre o DNA.
  - Mensagens de feedback de ação (*toasts*) devem ser compactas (máx. 1–2 linhas), posicionadas de forma discreta sem cobrir o DNA ou canais, e desaparecer suavemente de forma automática.

## 3. Paleta de Cores Semântica (CSS Variables)
As cores têm significado biológico fixo em todos os níveis:

```css
:root {
  /* Ambiente */
  --bg-cytoplasm-start: #0f172a;   /* Azul profundo suave */
  --bg-cytoplasm-end: #1e293b;
  --bg-nucleus-start: #1a1625;     /* Roxo escuro suave para níveis eucarióticos */
  --bg-nucleus-end: #2d243b;

  /* Estruturas Genéticas */
  --dna-backbone: #38bdf8;         /* Azul-petróleo / Ciano */
  --dna-promoter: #0284c7;
  --dna-operator: #f59e0b;         /* Âmbar */
  --mrna-strand: #a78bfa;          /* Lilás */

  /* Moléculas Funcionais */
  --activator-color: #10b981;      /* Esmeralda (CAP, HATs, Enhancers) */
  --repressor-color: #f43f5e;      /* Coral/Vermelho (LacI, HDACs, Silencers) */
  --enzyme-core: #6366f1;          /* Índigo (RNA Polimerase, Spliceossomo) */
  --small-molecule: #fbbf24;       /* Dourado (Alolactose, cAMP, Acetil) */
  --epigenetic-mark: #c084fc;      /* Violeta (Metilação/Acetilação) */

  /* Feedback e HUD */
  --hud-glass: rgba(15, 23, 42, 0.72);
  --hud-border: rgba(255, 255, 255, 0.12);
  --text-primary: #f8fafc;
  --text-muted: #94a3b8;
  --status-ok: #22c55e;
  --status-danger: #ef4444;

  /* Atmosfera Celular Reativa (Camada 0 — Feedback Diegético) */
  --cell-glow-crisis: rgba(244, 63, 94, 0.16);   /* Estresse energético / glicose crítica */
  --cell-glow-healthy: rgba(16, 185, 129, 0.16); /* Operon ativo / homeostase saudável */
  --cell-glow-surge: rgba(245, 158, 11, 0.18);   /* Saturação / sobrecarga de glicose */
}
```
4. Tipografia e Legibilidade
Fonte UI: Inter ou system-ui, sans-serif (limpa e neutra).

Fonte Dados/Genes: JetBrains Mono ou monospace para nomes de genes (lacZ, lacI), sequências e métricas celulares.

Regra de Texto na Tela: Rótulos dentro das moléculas devem ser curtos (ex.: LacI, RNApol, CAP). Explicações detalhadas ficam restritas ao Popup de Foco e ao Manual de Bancada.

Nomes Científicos: Todas as citações de nomes científicos (ex.: *Escherichia coli*, *E. coli*) devem ser grafadas em itálico (`<em>`) em briefings, popups, manuais, toasts e desafios.

5. Movimento e Micro-interações (CSS)
Movimento Browniano: Moléculas livres no citoplasma/nucleoplasma devem ter animação contínua e leve (translate de ±6px e rotate de ±4deg em ciclos de 4s a 7s, ease-in-out infinite alternate).

Feedback Físico:

Encaixe válido: Snap magnético suave + pulso luminoso (box-shadow ou stroke brilhante).

Impedimento estérico / Bloqueio: Animação de colisão (bump-and-detach: avança 8px, vibra horizontalmente e recua soltando-se).

Transcrição ativa: Deslizamento contínuo da RNA Polimerase sobre o DNA gerando uma fita de mRNA animada via stroke-dashoffset.

6. Mecânica de UI: "Lab Notes (Objetivo, Anotações e Dicas)"
Para evitar sobrecarga cognitiva e separar consulta de investigação dentro da **Célula**:

Descoberta (Scan): Moléculas novas flutuam na célula com destaque sutil (glow discreto e resposta ao hover/toque, sem anéis tracejados chamativos). Ao clicar/tocar, abre-se um Popup de Foco centralizado explicando sua função biológica e o item é registrado em **Anotações** no **Lab Notes**.

**Lab Notes (Gaveta Lateral):** Botão discreto no canto superior direito com dois ícones (caderno fechado quando recolhido, caderno aberto quando ativo) organizado em **3 abas claras**:
- **Objetivo:** Exibe a meta biológica da etapa atual e seus marcos de progresso (o que já foi cumprido e o que falta).
- **Anotações:** Reúne os registros descobertos pelo aluno em dois blocos: **Moléculas e Reguladores** (fichas) e **Estruturas Celulares** (notas contextuais, iniciando com `notebook:note`).
- **Dicas:** Apresenta cartões com **um fato observável na célula + uma pergunta orientadora** que instiga a curiosidade sem entregar a resposta pronta, com marcação `✓` ao concluir cada elo da cadeia causal.

Manipulação Direta: O arraste e o *crafting* (ex.: `cAMP + CAP`, `Fator σ + RNApol`) ocorrem diretamente dentro da **Célula**.

Suporte Híbrido (Desktop + Mobile): Toda ação de arrastar deve funcionar via Pointer Events (pointerdown, pointermove, pointerup) E também permitir o modo alternativo clique-para-selecionar + clique-no-alvo para acessibilidade em telas pequenas.

Se o aluno cometer 2 erros consecutivos no mesmo mecanismo, o botão do **Lab Notes** pulsa suavemente destacando a ficha relevante.

## 7. Sistema de Áudio (`SoundManager.ts`)
- **Trilha Sonora por Fase (MP3):** Cada nível pode possuir sua própria trilha ambiente em `public/audio/ambient-<levelId>.mp3`, reproduzida em loop com *fade-in* suave e atenuação (*ducking*) durante popups/modais.
- **Fallback Procedural Fluido:** Na ausência do MP3 da fase, sintetiza uma ambientação líquida/citoplasmática calma (ruído filtrado com LFO lento + sub-harmônico suave em baixo volume).
- **Efeitos de Interação Orgânicos (Web Audio API):** Síntese subtrativa com filtros e envelopes suaves (sem osciladores crus) para *scan*, encaixe/travar (`lock`), alosteria/destravar (`unlock`), abertura/fechamento de canais, *crafting*, colisão (`bump`) e conclusão.
- **Controle:** Botão discreto de som/mudo no `StatusHUD` (preferência persistida localmente) e desbloqueio automático no primeiro gesto do usuário.

---

## 8. Princípio Central de Fluxo: Mecanismo Biológico Primeiro & Nudge Visual
Esta diretriz é obrigatória para todos os níveis (`specs/02` a `specs/05`) e **deve ser especificada antes da implementação** de novas mecânicas, UI ou polimento:

### 8.1. Mecanismo Biológico Descrito Antes
- **Na especificação:** Cada etapa jogável de um nível deve primeiro descrever formalmente o **mecanismo biológico causal** (*condição ambiental → evento molecular → mudança estrutural/regulação → efeito fisiológico*) antes de definir animações, banners ou controles.
- **Na experiência do jogador:** O jogador deve perceber *o estado biológico* (o "porquê" celular) antes de ser conduzido a agir (o "como" mecânico). Nunca pedir uma ação abstrata sem que sua causa biológica já esteja visível na célula.

### 8.2. O Nudge Visual como Centro Principal do Fluxo
Para manter **rigor biológico real** sem tornar o jogo opaco ou dependente de paredes de texto, o **Nudge Visual** é o eixo central do fluxo de jogo, operando em **3 camadas escalonadas e não-bloqueantes**:
1. **Camada 0 — Estado Diegético Contínuo (0s):** O próprio ambiente celular comunica a fisiologia em tempo real (iluminação/cor do citoplasma reagindo a níveis críticos ou saturação, fluxo nos canais, porta lógica resultante do gene, entrada animada de novas enzimas).
2. **Camada 1 — Convite Visual Sutil (~6–8s de inatividade ou virada de fase):** Pulso luminoso suave na peça/estrutura que inicia o próximo elo biológico válido, atraindo o olhar periférico sem interromper a experimentação livre nem entregar a resposta em texto.
3. **Camada 2 — Trilha Causal Guiada (~14–16s de inatividade ou 2 erros consecutivos):** Arco vetorial pontilhado sutil sugerindo a relação espacial **origem → alvo** + destaque automático na dica correspondente e no **Lab Notes**. Desaparece instantaneamente assim que o jogador inicia a interação.

### 8.3. Regra de Alerta de Cascata
Qualquer ajuste no fluxo interativo ou na árvore de nudges de um nível que altere estados de Engine, eventos do `EventBus`, regras de descoberta/telemetria ou componentes globais (`StatusHUD`, `InteractionManager`, `MolecularPool`, `BenchManual`, `SoundManager`) deve registrar explicitamente os **ajustes em cascata** necessários nas demais specs relacionadas (`00`, `01`, `02`–`05`, `07`) antes da codificação.

---

## 9. Redação Pedagógica & Gatilhos de Leitura
- **Chamar à leitura pela forma e curiosidade:** Ao longo da construção de todos os textos do jogo (rótulos de abas, subtítulos, cartões do **Lab Notes**, banners e feedbacks), devemos usar gatilhos e estratégias de escrita que atraiam a leitura e melhorem o aprendizado — por exemplo, nomear a aba de apoio como **"Dicas"** em vez de *"Questões-Guia"*, abrir cartões com fatos observáveis na célula que despertam dúvida produtiva e evitar jargão seco sem gancho.
- **Sem recompensas extrínsecas por leitura:** Não é necessário criar recompensas objetivas (pontos ou bônus) pela leitura de textos; o engajamento deve vir da própria clareza, curiosidade e utilidade prática na simulação.

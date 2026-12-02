# 02 — Nível 1: O Interruptor Bacteriano (Operon *lac*)

> **Regra de Fluxo ([specs/00-visao-e-design-system.md](./00-visao-e-design-system.md#L93)):** Este documento descreve **primeiro o mecanismo biológico causal completo** e o **sistema de Nudge Visual em 3 camadas** antes dos detalhes de palco, máquina de estados e textos.

---

## 1. Mecanismo Biológico Causal (Descrito Antes da Mecânica)

A bactéria *Escherichia coli* economiza energia priorizando **glicose** (substrato preferencial) e só transcrevendo os genes do metabolismo da lactose (*lacZ, lacY, lacA*) quando há **escassez de glicose** E **presença de lactose**. A regulação funciona como uma **porta lógica biológica** combinando dois controles independentes:
- **Controle Negativo — Óperon Induzível Negativo (`LacI` / repressor *lac*):** Na ausência de lactose, o produto do gene regulador *lacI* (repressor *lac* / `LacI`) ocupa o Operador (`O`) e bloqueia fisicamente a RNA Polimerase (mantendo apenas transcrição basal mínima). A entrada de lactose gera o indutor **Alolactose**, que provoca mudança alostérica no repressor e libera o freio.
- **Controle Positivo — Repressão Catabólica (`CAP-cAMP`):** Na ausência de glicose, a Adenilato Ciclase (AC) mantém altos níveis de `cAMP`, ativando a proteína `CAP`. O complexo `CAP-cAMP` liga-se ao Sítio CAP, dobra o DNA e multiplica (~50×) a afinidade da RNA Polimerase pelo Promotor (`P`). Quando a AC está **inibida por glicose** (influxo externo ou acúmulo intracelular), a Fosfodiesterase (`PDE`) degrada o `cAMP` citoplasmático residual, deslocando o equilíbrio (`CAP-cAMP ⇌ CAP + cAMP`) e fazendo `CAP` se dissociar do DNA.

### Macro-Etapas Jogáveis (Aprendizado Mecânico → Domínio Fisiológico → Boss)
1. **Etapa 1 — Ciclo Guiado (Domínio Mecânico: Atos 0 a 3):**
   - **Ato 0 — Metabolismo Preferencial (`glucose-intro`):** *E. coli* consome glicose externa via sistema PTS. Glicose abundante inibe a AC (`cAMP` baixo) e a ausência de lactose mantém `LacI` no Operador (`O`). **Resultante:** Operon *lac* `OFF` (com botão `Pular ⏭`).
   - **Ato 1 — Transição Diáuxica & Liberação do Freio (`crisis` · Controle Negativo):** Glicose externa esgota; AC reativa e produz `cAMP`; lactose externa entra pela permease `LacY` (`Canal de Lactose`) e a β-galactosidase basal forma `Alolactose`, soltando `LacI` do Operador (`O`).
   - **Ato 2 — Iniciação & Controle Positivo (`crisis` · Basal → Máxima):** `RNApol` + `Fator σ70` formam `RNApol-σ` (experiência de **Transcrição Basal** sem `CAP-cAMP`). Combinando `cAMP + CAP` → `CAP-cAMP` no Sítio CAP → **Transcrição Máxima (100%)** gerando β-galactosidase e elevando glicose/ATP.
   - **Ato 3 — Retroalimentação Negativa / Desligamento (`surge`):** Glicose intracelular acumula (≥ 85%) e lactose externa escasseia. Com a AC inibida, `PDE` hidrolisa `cAMP` citoplasmático em `AMP` (deslocando o equilíbrio e soltando `CAP` do DNA), `EIIA^Glc` trava `LacY` (Exclusão de Indutor) dissipando `Alolactose`, e `LacI` volta ao Operador (`O`).
2. **Etapa 2 — Desafio de Homeostase (`phase: 'challenge'` — Sem Setas de Descanso):**
   - Ao concluir o 1º ciclo completo, dispara-se o **splash arcade `"STAGE CLEAR!"`** (`.stage-clear-burst` + evento sonoro `'audio:stage-clear'`) por ~2,6s, seguido do **modal de briefing da Etapa 2** (`challenge-briefing-backdrop`) pausando o jogo para explicar que as setas serão desligadas, o meio externo oscilará e o objetivo é manter a glicose intracelular na **faixa ideal (`35%–75%`) por 40 segundos acumulados** (`CHALLENGE_TARGET_MS = 40_000`). Ao clicar em **`Iniciar Desafio (40s)`**, dispara a contagem regressiva (`3 → 2 → 1 → VALENDO!`) antes de liberar o desafio.
   - **Sem setas de descanso (Camadas 1 e 2 desativadas):** a produção basal de β-gal sozinha é insuficiente (`2.2` vs `-4.4/s` de consumo celular), exigindo combinar controle positivo/negativo e responder às ondas ambientais de 32s (lactose → pulso de glicose → nova onda diáuxica → oscilação mista), com freio proativo (`PDE` / `EIIA`) liberado a partir de `>= 68%`.
3. **Etapa 3 — Evento Central do Boss (Trava de Saída) & Recompensa Final:**
   - Ao sustentar os 40s de homeostase (`phase: 'stabilized'`), dispara-se o **splash `"BOSS DETECTED!"`** (~2,6s) seguido do **evento central de alerta da Cepa Mutante #42** ("Trava de Saída" como teste final antes de avançar).
   - Somente após vencer o desafio de 40s libera-se o botão **"▶ Observar Célula Autônoma"** (e no futuro variantes de fase/Laboratório de Mutantes).

### Regras Biológicas Estritas (Meio Externo & AC)
- **Coerência com o Meio Externo:** `ext-lactose` e `ext-glucose` só existem no palco e só podem abrir seus canais quando há concentração real no meio externo (`extLactoseLevel > 1` e `extGlucoseLevel > 1`). Se a lactose externa se esgotar (`<= 1`) com o canal aberto, o influxo cessa e a alolactose se dissipa, liberando `LacI` ativo.
- **Condição da AC para `PDE`:** `CAP-cAMP` **só pode ser desativado pela `PDE` quando a Adenilato Ciclase estiver inibida** (`glucoseOpen || endogenousGlucoseInhibition`). Se a AC ainda estiver ativa produzindo `cAMP`, `PDE` não desmonta o complexo (`AC_STILL_ACTIVE`).

---

## 2. Sistema de Nudge Visual & Retorno Didático

### 2.1. Contrato Puro na Engine (`LacEngine.ts`)
A `LacEngine` expõe `getNextBiologicalNudge(state): BiologicalNudge | null` retornando `{ stepId, sourceId, targetId, objectiveText, biologicalReason, clueId }`.
- **Camada 0 (0s — Diegética):** Atmosfera celular reativa (`--cell-glow-crisis`, `--cell-glow-healthy`, `--cell-glow-surge`) + **Porta Lógica Didática** no topo esquerdo:
  - `LacI (Freio): BLOQUEANDO` / `LIBERADO`
  - `CAP-cAMP (Acelerador): OFF` / `ON`
  - **`→ OPERON LAC: OFF` / `BASAL` / `MÁXIMO (100%)`**
- **Camada 1 (~7s de inatividade na Etapa 1):** Pulso suave no elemento de origem do próximo elo biológico válido.
- **Camada 2 (~15s de inatividade ou 2 erros consecutivos na Etapa 1):** Arco vetorial pontilhado conectando **origem → alvo** + destaque na aba `Pistas` do Notebook. **Desaparece instantaneamente** ao iniciar interação OU assim que a molécula chega ao local válido. **Desativada na Etapa 2 (`challenge`).** **Sem penalidade na pontuação.**

### 2.2. Regras dos Nudges por Estado (`LacState`)
- **Sensibilidade estrita ao meio externo:** nunca sugerir importar lactose ou elevar controle positivo/máximo quando `extLactoseLevel <= 1`. Nunca sugerir `PDE` se a AC não estiver inibida.
- **Etapa 1 (`glucose-intro`, `crisis`, `surge`):** guia dinamicamente o próximo elo pendente (`ext-lactose → channel-lactose`, `allolactose → target-laci`, `camp → cap`, `cap-camp → zone-cap`, `sigma → rnap`, `rnap-sigma → zone-promoter`; e no `surge`: `pde → zone-cap` com AC inibida, `eiia → channel-lactose`, `laci → zone-operator`).
- **Etapa 2 (`challenge`):** `getNextBiologicalNudge` retorna `null` (zero setas/pulsos de guia), deixando o jogador interpretar a fisiologia pelos medidores e pelo meio externo.

### 2.3. HUD, Barra Inferior Unificada, Banners Centrais & Contagem Regressiva
- **Topo (`StatusHUD.ts`):** protagonismo no **Medidor de Glicose** (com faixa ideal `35%–75%` destacada) + **pílula sincronizada do cronômetro** (`.challenge-timer-pill`, `0s / 40s`, oculta em retrato extra-estreito `<= 560px` para evitar sobreposição com ATP) durante `phase === 'challenge'`, Homeostase/ATP secundário, Zoom, Áudio e Notebook (com abas `Fichas` e `Pistas`).
- **Centro Inferior da Célula (`.stage-bottom-status`):** barra compacta e limpa combinando **severidade + status atual + foco/orientação curta** (ex.: `Transcrição basal insuficiente · Combine cAMP + CAP`).
- **Widget Pronunciado do Desafio (`.challenge-hud-banner`):** durante `phase === 'challenge'`, exibe em destaque acima da barra inferior o cronômetro (`00s / 40s · faltam Xs`), barra de progresso, indicação explícita `CONTANDO` vs. `PAUSADO` e a meta `35%–75%`.
- **Feedback Híbrido Sem Obstrução, Splashes `"STAGE CLEAR!"` / `"BOSS DETECTED!"` & Contagens Regressivas:**
  - **Viradas de fase:** apenas os marcos iniciais (`DIAUXIC_INTRO`, `DIAUXIC_SHIFT`) usam `.concept-banner[data-placement="center"]` (`4,5s`); ao fechar `DIAUXIC_SHIFT`, dispara contagem regressiva (`3 → 2 → 1 → START!`). Ao concluir a Etapa 1 (`CHALLENGE_STARTED`), exibe splash arcade **`STAGE CLEAR!`** (~2,6s) seguido do Modal da Etapa 2 e contagem regressiva (`3 → 2 → 1 → VALENDO!`).
  - **Durante a Etapa 1 (`crisis`/`surge`/`stabilized`/`autonomous`):** `.concept-banner[data-placement="corner"]` abre como toast compacto no **canto superior direito** (`2,9s`), mantendo o citoplasma livre para arrastar moléculas.
  - **Durante a Etapa 2 (`challenge`, 40s):** suprime caixas de `.concept-banner` e exibe **callouts SVG diegéticos flutuantes** (`.reaction-callout`, `1,65s`, `pointer-events="none"`) diretamente acima do local de cada reação biológica.

---

## 3. Cenário, Briefing Inicial e Anatomia do Palco SVG (`LacView.ts`)
- **Ambiente:** Citoplasma de *Escherichia coli* (textura citoplasmática sutil sobre `--bg-cytoplasm-*` + iluminação reativa da Camada 0).
- **Briefing Narrativo Inicial (Onboarding):** Card limpo em 2 passos contextualizando a transição diáuxica em *Escherichia coli* com botão **"Entrar na Célula"**.
- **Borda Superior (Membrana Celular de Borda a Borda):** Bicamada lipídica em arco convexo atravessando 100% da largura, separando o Meio Extracelular (mucosa intestinal) do Citoplasma:
  1. `Canal de Lactose` (`LacY` / Permease): ativa ao arrastar **Lactose externa** em contato (quando `extLactoseLevel > 1`); no `surge`/picos de glicose, é travado fisicamente por **`EIIA^Glc`** (Exclusão de Indutor).
  2. `Canal de Glicose` (PTS): ativo durante `glucose-intro`; quando há pulso de **Glicose externa** (`extGlucoseLevel > 1`), permite importar glicose e inibir a Adenilato Ciclase.
- **Enzimas Automáticas e Tradução:**
  - **Adenilato Ciclase** (membrana): produz `cAMP` quando não há inibição por glicose externa ou acúmulo intracelular.
  - **β-galactosidase basal**: converte lactose importada em `Alolactose`.
  - **Ribossomos + β-galactosidase**: traduzem o mRNA policistrônico em novas cópias de β-galactosidase, clivando lactose em glicose + galactose.
- **Centro (Dupla Hélice de DNA do Operon *lac* + Cromossomo Circular em Perspectiva):**
  1. `zone-cap` (**Sítio CAP**): Encaixe semicircular esmeralda.
  2. `zone-promoter` (**Promotor `P`**): Encaixe retangular azul-petróleo.
  3. `zone-operator` (**Operador `O`**): Encaixe triangular âmbar (inicia **ocupado** por `LacI`).
  4. `genes-structural` (**`lacZ` | `lacY` | `lacA`**): Região transcrita pela holoenzima `RNApol-σ`.

---

## 4. Catálogo de Moléculas, Descoberta Progressiva & Notebook
O Notebook inicia apenas com a nota de contexto inicial (`LAC_INITIAL_NOTE`) e exibe as abas **`Fichas`** e **`Pistas`**.
- **Arrastar uma molécula ainda não descoberta:** descoberta silenciosa (`interaction:discover`) sem modal bloqueante.
- **Clique/toque curto:** seleciona e exibe botão `ⓘ Ficha` para abrir o card de inspeção voluntariamente.

| ID | Label | Disponibilidade | Função / Comportamento |
| :--- | :--- | :--- | :--- |
| `laci` | `LacI` | Preso em `zone-operator`; volta livre e arrastável quando `!lactoseOpen && !repressorBound` | Repressor *lac* (controle induzível negativo). Bloqueia fisicamente a `RNApol-σ`. |
| `rnap` | `RNApol` | Disponível desde o início | Enzima central da RNA Polimerase. Precisa do `Fator σ` para reconhecer `P`. |
| `sigma` | `Fator σ` | Disponível desde o início | Subunidade geral $\sigma^{70}$ da holoenzima para reconhecimento do Promotor. Combina com `RNApol` → `RNApol-σ`. |
| `rnap-sigma` | `RNApol-σ` | Criado via *crafting* (`Fator σ` + `RNApol`) | Holoenzima ativa. Reconhece `zone-promoter` e inicia transcrição. |
| `allolactose` | `Alolactose` | Formada no citoplasma quando `Canal de Lactose` está aberto | Indutor alostérico gerado pela β-gal basal. Solta `LacI` do Operador (`O`). |
| `cap` | `CAP` | Disponível desde o início | Proteína ativadora catabólica (repressão catabólica / controle positivo). Inativa sem `cAMP`. |
| `camp` | `cAMP` | Disponível quando `!glucoseOpen && !endogenousGlucoseInhibition` | Sinalizador de escassez de glicose. Combina com `CAP` → `CAP-cAMP`. |
| `cap-camp` | `CAP-cAMP` | Criado via *crafting* (`cAMP` + `CAP`) | Complexo ativo. Encaixa em `zone-cap`, dobra o DNA e eleva transcrição para `HIGH`. |
| `pde` | `PDE` | Disponível quando `capCampBound && (glucoseOpen || endogenousGlucoseInhibition)` | Fosfodiesterase: degrada `cAMP` citoplasmático em `AMP` com AC inibida, deslocando o equilíbrio para soltar `CAP` do DNA. |
| `eiia` | `EIIA^Glc` | Disponível no `surge` ou em picos de glicose no `challenge` enquanto `lactoseOpen && !eiiaBound` | Proteína PTS desfosforilada (fisiologia complementar em *E. coli*): trava `LacY` (Exclusão de Indutor). |

---

## 5. Máquina de Estados Biológicos (`LacEngine.ts`)

```ts
export const CHALLENGE_TARGET_MS = 40_000;
export const IDEAL_GLUCOSE_MIN = 35;
export const IDEAL_GLUCOSE_MAX = 75;

export type TranscriptionRate = 'NONE' | 'BASAL' | 'HIGH';
export type LacPhase =
  | 'glucose-intro'
  | 'crisis'
  | 'surge'
  | 'challenge'
  | 'stabilized'
  | 'autonomous';
```

### Principais Transições
1. **`DIAUXIC_SHIFT`:** Fim de `glucose-intro` (6,5s ou `Pular ⏭`) → `phase = 'crisis'`.
2. **Ativação (`LACTOSE_INFLUX`, `ALLOSTERIC_SHIFT`, `TRANSCRIPTION_BASAL`, `COMPLEX_FORMED`, `CAP_CAMP_BOUND`, `TRANSCRIPTION_HIGH`):** eleva glicose intracelular e ATP.
3. **`HOMEOSTASIS_SURGE`:** `intracellularGlucose >= 85` em `crisis` → `phase = 'surge'`, inibe AC endogenamente, habilita `PDE` e `EIIA^Glc`.
4. **`CHALLENGE_STARTED`:** Ao completar o 1º desligamento completo no `surge` (`PDE` + `EIIA^Glc` + `LacI`) → `phase = 'challenge'`, `cycleCompleted = true`, splash `"STAGE CLEAR!"` → modal de briefing da Etapa 2 com meta de `40s` na faixa ideal (`35%–75%`) sob ondas externas de 32s e sem setas de guia.
5. **`CHALLENGE_COMPLETED`:** Ao acumular `40_000ms` com `intracellularGlucose` entre `35%` e `75%` → `phase = 'stabilized'`, `challengeCompleted = true`, dispara o splash **`"BOSS DETECTED!"`**, abre o **Evento Central do Boss** e libera o **Modo Célula Autônoma**.

---

## 6. Evento Central do Boss & Laboratório Interativo (Cepa Mutante #42)
Ao concluir o desafio de 40s, dispara-se o splash `"BOSS DETECTED!"` e abre-se o **evento central do Boss**, conduzindo ao **Laboratório Interativo da Cepa Mutante #42** (máquina de estados pura em `LacBossEngine.ts`):

1. **Teste ao vivo do repressor mutante (`LacI*`):** arrastar/tocar `LacI*` em direção ao Operador `(O)` faz o repressor **ricochetear** (`.is-boss-recoiling`), demonstrando a perda de afinidade pelo Operador.
2. **Banca de estímulos ambientais:** botões **`+ Pulso de Glicose`** (derruba `CAP-cAMP` e cai para `BASAL`, provando que `CAP` e Promotor funcionam, mas `β-gal` não desliga) e **`+ Pulso de Lactose`** (confirma insensibilidade ao indutor na cepa constitutiva).
3. **Conserto Genético por Complementação em *trans* (`LAC_BOSS_PLASMIDS`):** o jogador arrasta ou seleciona o plasmídeo funcional correto (**`Gene lacI+`** vs. `Gene CAP+` / `Promotor P+`), formando um diploide parcial (`lacI−/lacI+`) cujo produto `LacI+` difusível bloqueia em *trans* o Operador `(O)` e desliga a expressão constitutiva.

*Atalho exclusivo de desenvolvimento (`import.meta.env.DEV`):* parâmetros `?jump=boss`, `?jump=boss-lab`, `?jump=challenge&challengeSec=5` ou `?jump=stageclear`, além do atalho `Shift+B`.

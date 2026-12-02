import type { MoleculeSpec } from '../../core/types';

export const LAC_LEVEL_ID = 'level1-lac';

export type ConceptBannerTone =
  | 'small-molecule'
  | 'repressor'
  | 'activator'
  | 'enzyme'
  | 'warning'
  | 'success';

export interface ConceptBannerSpec {
  eyebrow: string;
  title: string;
  subtitle: string;
  tone: ConceptBannerTone;
}

export const LAC_CONCEPT_BANNERS: Record<string, ConceptBannerSpec> = {
  LACTOSE_INFLUX: {
    eyebrow: 'Indução · Membrana',
    title: 'INFLUXO DE LACTOSE',
    subtitle: 'A permease LacY importa lactose; a β-gal basal forma o indutor Alolactose.',
    tone: 'small-molecule',
  },
  ALLOSTERIC_SHIFT: {
    eyebrow: 'Óperon Induzível Negativo',
    title: 'REPRESSÃO DESATIVADA (INDUÇÃO)',
    subtitle: 'A alolactose (indutor) inativou o repressor lac (LacI) e liberou o Operador (O).',
    tone: 'repressor',
  },
  COMPLEX_FORMED: {
    eyebrow: 'Sinalização · Escassez de Glicose',
    title: 'ATIVADOR CAP-cAMP MONTADO',
    subtitle: 'O cAMP ativou a proteína CAP para atuar no controle positivo do DNA.',
    tone: 'activator',
  },
  CAP_CAMP_BOUND: {
    eyebrow: 'Controle Positivo · CAP-cAMP',
    title: 'CONTROLE POSITIVO ATIVADO',
    subtitle: 'CAP-cAMP dobra o DNA e multiplica a afinidade da RNA Polimerase pelo Promotor.',
    tone: 'activator',
  },
  RNAP_SIGMA_FORMED: {
    eyebrow: 'Iniciação da Transcrição',
    title: 'HOLOENZIMA RNApol-σ MONTADA',
    subtitle: 'O Fator σ permite que a RNA Polimerase reconheça especificamente o Promotor (P).',
    tone: 'enzyme',
  },
  RNAP_SIGMA_BUMPED: {
    eyebrow: 'Iniciação Bloqueada · Controle Negativo',
    title: 'RNApol-σ70 BLOQUEADA PELO LacI',
    subtitle: 'A holoenzima foi ao Promotor (P), mas o repressor LacI impediu a passagem.',
    tone: 'repressor',
  },
  METABOLIC_RESET: {
    eyebrow: 'Consumo Basal de Glicose · Retorno',
    title: 'GLICOSE BAIXOU · AC E LacY LIBERADOS',
    subtitle: 'Sem excesso de glicose, EIIA^Glc se solta do canal e a Adenilato Ciclase volta a gerar cAMP.',
    tone: 'activator',
  },
  TRANSCRIPTION_BASAL: {
    eyebrow: 'Controle Negativo Livre · Sem Ativador',
    title: 'TRANSCRIÇÃO BASAL (INSUFICIENTE)',
    subtitle: 'Sem controle positivo (CAP-cAMP), a expressão dos genes é fraca demais.',
    tone: 'warning',
  },
  TRANSCRIPTION_HIGH: {
    eyebrow: 'Indução + Controle Positivo',
    title: 'EXPRESSÃO MÁXIMA DO OPERON LAC',
    subtitle: 'Ambos os controles alinhados: síntese acelerada de lacZ, lacY e lacA!',
    tone: 'success',
  },
  GLUCOSE_DROP: {
    eyebrow: 'Repressão Catabólica (Controle Positivo)',
    title: 'CONTROLE POSITIVO INIBIDO',
    subtitle: 'A glicose inibe a Adenilato Ciclase, derruba o cAMP e impede a ativação por CAP-cAMP.',
    tone: 'warning',
  },
  LACTOSE_CLOSED: {
    eyebrow: 'Controle Negativo · Repressão',
    title: 'REPRESSÃO RESTAURADA',
    subtitle: 'Sem alolactose, o repressor LacI voltou a bloquear o Operador (O).',
    tone: 'repressor',
  },
  HOMEOSTASIS_SURGE: {
    eyebrow: 'Retroalimentação Negativa',
    title: 'SOBRECARGA DE GLICOSE',
    subtitle: 'Glicose alta inibe a AC e a lactose escasseia — hora de desligar o operon.',
    tone: 'warning',
  },
  DIAUXIC_INTRO: {
    eyebrow: 'Óperon Induzível Negativo · Repouso',
    title: 'METABOLISMO DE GLICOSE',
    subtitle: 'Com glicose alta e sem lactose, o repressor lac (LacI) mantém o óperon desligado.',
    tone: 'activator',
  },
  DIAUXIC_SHIFT: {
    eyebrow: 'Transição Diáuxica',
    title: 'GLICOSE ESGOTADA · LACTOSE CHEGOU',
    subtitle:
      'Consulte o Lab Notes, explore as moléculas e siga as dicas.<br>Cuidado: erros em excesso custam pontos e vidas.',
    tone: 'small-molecule',
  },
  INDUCER_EXCLUSION: {
    eyebrow: 'Exclusão de Indutor · Membrana',
    title: 'ENTRADA DE LACTOSE BLOQUEADA',
    subtitle: 'EIIA^Glc bloqueou a permease LacY, interrompendo a entrada de lactose.',
    tone: 'repressor',
  },
  PDE_CLEAVED: {
    eyebrow: 'Repressão Catabólica · Queda de cAMP',
    title: 'CONTROLE POSITIVO DESATIVADO',
    subtitle: 'A PDE reduziu o cAMP citoplasmático, deslocando o equilíbrio e soltando CAP do DNA.',
    tone: 'activator',
  },
  ALLOLACTOSE_CLEARED: {
    eyebrow: 'Controle Negativo · Reativação',
    title: 'ALOLACTOSE DISSIPADA',
    subtitle: 'Sem o indutor alolactose, o repressor LacI recuperou sua forma ativa.',
    tone: 'repressor',
  },
  HOMEOSTASIS_STABILIZED: {
    eyebrow: 'Controle Negativo + Positivo OFF',
    title: 'HOMEOSTASE ESTABILIZADA',
    subtitle: 'Óperon induzível desligado no momento certo com a reserva energética preservada!',
    tone: 'success',
  },
  CHALLENGE_STARTED: {
    eyebrow: 'Etapa 2 · Domínio Real',
    title: 'DESAFIO DE HOMEOSTASE',
    subtitle: 'Mantenha a glicose na faixa ideal (35%–75%) por 40s lendo o meio externo.',
    tone: 'activator',
  },
  CHALLENGE_COMPLETED: {
    eyebrow: 'Homeostase Dominada',
    title: 'DESAFIO CONCLUÍDO · BOSS LIBERADO',
    subtitle: 'Anomalia crítica detectada — prepare-se para diagnosticar a Cepa Mutante #42!',
    tone: 'success',
  },
  AUTONOMOUS_STARTED: {
    eyebrow: 'Sistema Vivo · Ciclo Completo',
    title: 'MODO CÉLULA AUTÔNOMA',
    subtitle: 'Observe os controles negativo e positivo alternando em tempo real.',
    tone: 'activator',
  },
};

export interface ReactionCalloutSpec {
  label: string;
  x: number;
  y: number;
  tone: ConceptBannerSpec['tone'];
}

export const LAC_REACTION_CALLOUTS: Record<string, ReactionCalloutSpec> = {
  LACTOSE_INFLUX: { label: 'LacY ON · +Alolactose', x: 340, y: 145, tone: 'small-molecule' },
  ALLOSTERIC_SHIFT: { label: 'LacI Solto · Operador Livre!', x: 570, y: 382, tone: 'repressor' },
  COMPLEX_FORMED: { label: 'CAP-cAMP Montado!', x: 195, y: 210, tone: 'activator' },
  CAP_CAMP_BOUND: { label: 'CAP-cAMP +100%!', x: 245, y: 382, tone: 'activator' },
  RNAP_SIGMA_FORMED: { label: 'RNApol-σ Pronta!', x: 755, y: 195, tone: 'enzyme' },
  RNAP_SIGMA_BUMPED: { label: 'Bloqueada pelo LacI!', x: 465, y: 392, tone: 'repressor' },
  TRANSCRIPTION_BASAL: { label: 'Transcrição Basal', x: 415, y: 392, tone: 'warning' },
  TRANSCRIPTION_HIGH: { label: 'Operon ON · 100%!', x: 415, y: 382, tone: 'success' },
  GLUCOSE_DROP: { label: 'Glicose Inibiu AC!', x: 790, y: 145, tone: 'warning' },
  LACTOSE_CLOSED: { label: 'LacI Bloqueando (O)', x: 570, y: 382, tone: 'repressor' },
  INDUCER_EXCLUSION: { label: 'EIIA · LacY Travado!', x: 340, y: 145, tone: 'repressor' },
  PDE_CLEAVED: { label: 'PDE · CAP-cAMP OFF', x: 245, y: 382, tone: 'activator' },
  ALLOLACTOSE_CLEARED: { label: 'Alolactose Dissipada', x: 570, y: 382, tone: 'repressor' },
  HOMEOSTASIS_SURGE: { label: 'Sobrecarga de Glicose!', x: 956, y: 145, tone: 'warning' },
  METABOLIC_RESET: { label: 'AC & LacY Liberados', x: 600, y: 165, tone: 'activator' },
  HOMEOSTASIS_STABILIZED: { label: 'Operon OFF · Equilíbrio!', x: 570, y: 382, tone: 'success' },
};

export interface BriefingVisualItem {
  badge: string;
  title: string;
  detail: string;
  tone: 'glucose' | 'lactose' | 'operon' | 'ideal' | 'waves' | 'noguide';
}

export interface LevelBriefing {
  eyebrow: string;
  title: string;
  summary: string;
  items: BriefingVisualItem[];
  ctaLabel: string;
}

export const LAC_BRIEFING: LevelBriefing = {
  eyebrow: 'Nível 1 · Operon lac',
  title: 'Controle de Expressão em <em>Escherichia coli</em>',
  summary:
    'Esta bactéria <em>E. coli</em> está consumindo glicose no intestino humano. Em instantes, a glicose externa vai se esgotar e uma onda de lactose chegará ao meio — você precisará assumir o controle do operon para mantê-la viva.',
  items: [
    { badge: '1 · CRISE', title: 'Glicose acaba', detail: 'Lactose chega ao meio externo.', tone: 'glucose' },
    { badge: '2 · ATIVAR', title: 'Ligue o Operon', detail: 'Solte LacI e ative CAP-cAMP.', tone: 'lactose' },
    { badge: '3 · POUPAR', title: 'Desligue no pico', detail: 'Inverta o ciclo com glicose alta.', tone: 'operon' },
  ],
  ctaLabel: 'Entrar na Célula',
};

export type ChallengeBriefing = LevelBriefing;

export const LAC_CHALLENGE_BRIEFING: ChallengeBriefing = {
  eyebrow: 'Etapa 2 · Domínio Real',
  title: 'Desafio de Homeostase (40s)',
  summary:
    'Sem guias: use o que aprendeu e mantenha o equilíbrio na célula por 40s enquanto o meio externo varia.',
  items: [],
  ctaLabel: 'Iniciar Desafio (40s)',
};

export const LAC_INITIAL_NOTE = {
  id: 'lac-initial-guide',
  tag: 'Missão · Início',
  role: 'Guia da Fase',
  title: 'Crise Metabólica: Como Começar',
  description:
    'A E. coli inicia consumindo glicose; quando ela acaba, a lactose chega ao meio. Consulte este Lab Notes sempre que quiser revisar o papel de cada molécula ou estrutura celular.',
} as const;

export interface MutationOption {
  id: 'A' | 'B' | 'C';
  text: string;
  correct: boolean;
  feedback: string;
}

export interface ExitMutationChallenge {
  title: string;
  scenario: string;
  question: string;
  options: readonly MutationOption[];
  successSummary: string;
}

export const LAC_MOLECULE_CATALOG: ReadonlyArray<Omit<MoleculeSpec, 'discovered' | 'available'>> = [
  {
    id: 'laci',
    label: 'LacI',
    fullName: 'Repressor lac (Proteína LacI)',
    role: 'repressor',
    summary: 'Codificado pelo gene regulador lacI (controle induzível negativo). Ocupa o Operador (O) sem lactose e bloqueia a RNA Polimerase.',
    manualEntry:
      'Repressor lac (LacI): Produto do gene regulador lacI. No óperon lac (induzível negativo), liga-se ao Operador (O) na ausência de lactose e bloqueia fisicamente a RNA Polimerase.',
  },
  {
    id: 'rnap',
    label: 'RNApol',
    fullName: 'RNA Polimerase Central (RNApol)',
    role: 'enzyme',
    summary: 'Enzima central da RNA Polimerase. Precisa se associar ao Fator σ para reconhecer o Promotor (P).',
    manualEntry:
      'RNA Polimerase Central (RNApol): Sem o fator sigma (σ70), a enzima central não possui afinidade específica pelo Promotor. Associe-a ao Fator σ para formar a holoenzima RNApol-σ.',
  },
  {
    id: 'sigma',
    label: 'Fator σ',
    fullName: 'Fator Sigma (σ70)',
    role: 'enzyme',
    summary: 'Subunidade de reconhecimento do Promotor. Associe à RNApol central para formar a holoenzima ativa.',
    manualEntry:
      'Fator Sigma (σ70): Subunidade geral da transcrição bacteriana (holoenzima) que confere à RNA Polimerase o reconhecimento específico das caixas -35 e -10 do Promotor (P).',
  },
  {
    id: 'rnap-sigma',
    label: 'RNApol-σ',
    fullName: 'Holoenzima RNApol-σ',
    role: 'enzyme',
    summary: 'Holoenzima ativa capaz de reconhecer o Promotor (P) e transcrever os genes lacZ, lacY e lacA.',
    manualEntry:
      'Holoenzima RNApol-σ: Complexo formado pela RNApol central + Fator σ70. Reconhece o Promotor (P) e inicia a síntese do mRNA policistrônico.',
  },
  {
    id: 'allolactose',
    label: 'Alolactose',
    fullName: 'Alolactose (Indutor Alostérico)',
    role: 'small-molecule',
    summary: 'Isômero da lactose gerado por β-galactosidase basal. Liga-se ao LacI e o desprende do Operador.',
    manualEntry:
      'Alolactose: Isômero da lactose gerado no citoplasma pela atividade basal residual de β-galactosidase quando a lactose entra na célula. Atua como indutor: liga-se ao repressor LacI e altera sua forma tridimensional (alosteria), fazendo-o soltar do DNA.',
  },
  {
    id: 'cap',
    label: 'CAP',
    fullName: 'Proteína Ativadora Catabólica (CAP)',
    role: 'activator',
    summary: 'Ativador transcricional. Sozinha apresenta conformação fechada e não se encaixa no sítio CAP.',
    manualEntry:
      'CAP + cAMP (Controle Positivo / Repressão Catabólica): Apesar do nome "repressão catabólica", trata-se de controle positivo. Sem glicose, o cAMP acumula-se e ativa a CAP; o complexo CAP-cAMP dobra o DNA e multiplica (~50×) a afinidade da RNA Polimerase pelo Promotor. Com glicose alta, a adenilato ciclase é inibida e o cAMP cai.',
  },
  {
    id: 'camp',
    label: 'cAMP',
    fullName: 'AMP Cíclico (cAMP)',
    role: 'small-molecule',
    summary: 'Sinalizador de escassez de glicose produzido pela adenilato ciclase. Ativa a proteína CAP.',
    manualEntry:
      'CAP + cAMP: Sinalizador intracelular acumulado quando não há glicose disponível. Ao se ligar à proteína CAP (crafting cAMP + CAP), induz a conformação ativa capaz de recrutar a RNA Polimerase.',
  },
  {
    id: 'cap-camp',
    label: 'CAP-cAMP',
    fullName: 'Complexo Ativo CAP-cAMP',
    role: 'activator',
    summary: 'Complexo semicircular aberto. Encaixa no sítio CAP e estabiliza a RNApol para transcrição máxima.',
    manualEntry:
      'Complexo CAP-cAMP: Forma ativa da proteína CAP ligada ao cAMP. Encaixa-se no sítio CAP a montante do promotor e aumenta drasticamente o recrutamento da RNApol, elevando a transcrição de basal para máxima.',
  },
  {
    id: 'pde',
    label: 'PDE',
    fullName: 'Fosfodiesterase (PDE)',
    role: 'enzyme',
    summary: 'Hidrolisa cAMP citoplasmático em AMP quando a glicose inibe a AC, deslocando o equilíbrio e fazendo CAP se soltar do DNA.',
    manualEntry:
      'Fosfodiesterase (PDE): Quando a glicose inibe a adenilato ciclase, a PDE degrada o cAMP livre no citoplasma em AMP inativo. A queda de cAMP desloca o equilíbrio químico (CAP-cAMP ⇌ CAP + cAMP), fazendo o ativador CAP se dissociar do DNA e desligando o controle positivo.',
  },
  {
    id: 'eiia',
    label: 'EIIA^Glc',
    fullName: 'Proteína EIIA^Glc (Exclusão de Indutor)',
    role: 'repressor',
    summary: 'Na presença de glicose abundante, liga-se fisicamente à Lactose Permease (LacY) e bloqueia a entrada de lactose.',
    manualEntry:
      'EIIA^Glc (Sistema PTS · Fisiologia de E. coli): Mecanismo complementar da repressão catabólica. Com glicose alta, sua forma desfosforilada liga-se à permease LacY, bloqueando a entrada de lactose (Exclusão de Indutor) e acelerando o retorno do repressor LacI ao Operador.',
  },
];

export interface StageContextInfo {
  id: string;
  tag: string;
  role: 'enzyme' | 'small-molecule' | 'activator' | 'repressor';
  title: string;
  description: string;
  hint: string;
}

export const LAC_STAGE_CONTEXT_INFO: Record<string, StageContextInfo> = {
  'channel-lactose': {
    id: 'channel-lactose',
    tag: 'Permease',
    role: 'small-molecule',
    title: 'Canal de Lactose (LacY / Permease)',
    description:
      'Transportador de membrana responsável pela entrada de lactose do meio extracelular para o citoplasma.',
    hint: 'Arraste Lactose externa para abrir o transporte; na sobrecarga de glicose, use EIIA^Glc para travá-lo (Exclusão de Indutor).',
  },
  'channel-glucose': {
    id: 'channel-glucose',
    tag: 'PTS',
    role: 'activator',
    title: 'Transportador de Glicose',
    description:
      'Quando há glicose externa disponível, sua entrada acoplada inibe a enzima adenilato ciclase na membrana, derrubando os níveis de cAMP.',
    hint: 'Experimento de contraste: arraste a Glicose externa até este canal para observar a repressão catabólica.',
  },
  'adenylate-cyclase': {
    id: 'adenylate-cyclase',
    tag: 'Enzima',
    role: 'enzyme',
    title: 'Adenilato Ciclase',
    description:
      'Enzima associada à membrana que converte ATP em cAMP quando não há entrada de glicose. A entrada de glicose inibe sua atividade.',
    hint: 'Enquanto o canal de glicose estiver fechado, ela mantém o cAMP disponível para ativar CAP.',
  },
  'beta-gal-basal': {
    id: 'beta-gal-basal',
    tag: 'Enzima Basal',
    role: 'enzyme',
    title: 'β-galactosidase Basal',
    description:
      'Mesmo com o operon lac reprimido, existem poucas cópias residuais de β-galactosidase que convertem parte da lactose que entra em Alolactose.',
    hint: 'Após a entrada de lactose, esta enzima gera a Alolactose no citoplasma.',
  },
  ribosome: {
    id: 'ribosome',
    tag: 'Tradução',
    role: 'enzyme',
    title: 'Ribossomos Bacterianos',
    description:
      'Ao surgir mRNA policistrônico da transcrição, os ribossomos montam-se sequencialmente sobre a fita e traduzem novas enzimas β-galactosidase.',
    hint: 'A β-galactosidase gerada cliva a lactose que entra de um lado em glicose e galactose do outro.',
  },
  'gene-lacz': {
    id: 'gene-lacz',
    tag: 'Gene lacZ',
    role: 'enzyme',
    title: 'Gene lacZ → β-galactosidase',
    description:
      'Codifica a enzima β-galactosidase, que hidrolisa a lactose (dissacarídeo) em glicose e galactose, além de converter parte da lactose em alolactose.',
    hint: 'Sem lacZ funcional, a célula não consegue metabolizar a lactose nem produzir o indutor alolactose.',
  },
  'gene-lacy': {
    id: 'gene-lacy',
    tag: 'Gene lacY',
    role: 'small-molecule',
    title: 'Gene lacY → Lactose Permease',
    description:
      'Codifica a proteína de membrana Lactose Permease, o transportador responsável por importar lactose do meio extracelular para o citoplasma.',
    hint: 'Mutações em lacY impedem a entrada eficiente de lactose na bactéria.',
  },
  'gene-laca': {
    id: 'gene-laca',
    tag: 'Gene lacA',
    role: 'activator',
    title: 'Gene lacA → Tiogalactosídeo Transacetilase',
    description:
      'Codifica uma enzima acessória que transfere grupos acetil para β-galactosídeos não metabolizáveis, auxiliando na detoxificação celular.',
    hint: 'É transcrita no mesmo mRNA policistrônico junto com lacZ e lacY.',
  },
  'ext-lactose': {
    id: 'ext-lactose',
    tag: 'Meio Externo',
    role: 'small-molecule',
    title: 'Lactose Extracelular',
    description:
      'Dissacarídeo abundante fora da bactéria após a ingestão de leite. Precisa atravessar a membrana pela permease específica para entrar no citoplasma.',
    hint: 'Arraste (ou selecione e toque) esta Lactose até o Canal de Lactose na membrana para iniciar o influxo.',
  },
  'ext-glucose': {
    id: 'ext-glucose',
    tag: 'Experimento de Contraste',
    role: 'small-molecule',
    title: 'Glicose Extracelular',
    description:
      'Substrato preferencial da bactéria. Quando disponível e importada, inibe a adenilato ciclase na membrana e reduz os níveis de cAMP.',
    hint: 'Arraste (ou selecione e toque) até o Canal de Glicose para observar a repressão catabólica em ação.',
  },
};

export const LAC_EXIT_MUTATION: ExitMutationChallenge = {
  title: 'Anomalia Detectada na Cepa Mutante #42',
  scenario:
    'Uma colônia de <em>E. coli</em> está produzindo β-galactosidase sem parar, mesmo sem nenhuma lactose no meio.',
  question: 'Qual mutação explica esse comportamento?',
  options: [
    {
      id: 'A',
      text: 'Mutação que impede a ligação do complexo CAP-cAMP ao DNA.',
      correct: false,
      feedback:
        'Incorreto. Sem a ligação de CAP-cAMP, o controle positivo falha e a transcrição cai para o nível basal mesmo com lactose — isso nunca deixaria o gene ligado sem parar.',
    },
    {
      id: 'B',
      text: 'Mutação de perda de função no gene lacI, impedindo o repressor de se ligar ao Operador.',
      correct: true,
      feedback:
        'Diagnóstico confirmado! Sem LacI funcional ligado ao Operador, o freio desaparece e o operon fica ligado sem parar mesmo sem lactose.',
    },
    {
      id: 'C',
      text: 'Mutação que destrói o Promotor do operon lac.',
      correct: false,
      feedback:
        'Incorreto. Destruir o Promotor impede o reconhecimento e o encaixe da RNA Polimerase, causando ausência de transcrição em qualquer condição.',
    },
  ],
  successSummary:
    'Mutação lacI− diagnosticada! O plasmídeo com lacI+ atuou em trans (diploide parcial), restaurando o repressor lac e o controle induzível negativo.',
};

export interface BossRescuePlasmid {
  id: 'cap-plus' | 'laci-plus' | 'promoter-plus';
  badge: string;
  title: string;
  subtitle: string;
  correct: boolean;
}

export const LAC_BOSS_PLASMIDS: readonly BossRescuePlasmid[] = [
  {
    id: 'cap-plus',
    badge: 'Plasmídeo A',
    title: 'Plasmídeo com CAP funcional',
    subtitle: 'Fornece uma cópia ativa do ativador CAP',
    correct: false,
  },
  {
    id: 'laci-plus',
    badge: 'Plasmídeo B',
    title: 'Plasmídeo com LacI funcional',
    subtitle: 'Fornece uma cópia ativa (lacI+) do repressor lac em trans',
    correct: true,
  },
  {
    id: 'promoter-plus',
    badge: 'Plasmídeo C',
    title: 'Plasmídeo com Promotor P funcional',
    subtitle: 'Fornece a região do Promotor onde a RNApol se liga',
    correct: false,
  },
];

export const LAC_ERROR_TITLES: Record<string, string> = {
  CAP_INACTIVE: 'CAP sozinha no Sítio CAP',
  CAMP_NEEDS_CAP: 'cAMP levado direto ao DNA',
  RNAP_NEEDS_SIGMA: 'RNApol sem Fator σ no Promotor',
  BUMP_REPRESSOR: 'RNApol bloqueada pelo LacI no Operador',
  WRONG_SITE_RNAP: 'RNApol levada ao Operador em vez do Promotor',
  AC_STILL_ACTIVE: 'PDE usada com Adenilato Ciclase ainda ativa',
  LACI_STILL_INHIBITED: 'LacI levado ao Operador com Canal de Lactose aberto',
  CHANNEL_LOCKED_EIIA: 'Lactose barrada pela permease travada (EIIA^Glc)',
  LOW_CAMP: 'Tentativa de montar CAP-cAMP sem cAMP disponível',
  NO_ALLOLACTOSE: 'Alolactose indisponível no citoplasma',
  SIGMA_NOT_READY: 'Fator σ indisponível',
  WRONG_TARGET: 'Encaixe molecular incompatível',
};

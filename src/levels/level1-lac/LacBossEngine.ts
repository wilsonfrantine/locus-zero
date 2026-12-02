export type BossPlasmidId = 'cap-plus' | 'laci-plus' | 'promoter-plus';
export type BossTranscriptionState = 'HIGH' | 'BASAL' | 'OFF';

export const BOSS_PLASMID_IDS: readonly BossPlasmidId[] = [
  'cap-plus',
  'laci-plus',
  'promoter-plus',
];

/**
 * Embaralha os plasmídeos de resgate (Fisher–Yates) para que a opção correta caia
 * aleatoriamente nas posições A, B ou C a cada abertura do Laboratório do Boss.
 */
export function getShuffledBossPlasmidOrder(rng: () => number = Math.random): BossPlasmidId[] {
  const copy = [...BOSS_PLASMID_IDS];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface LacBossState {
  glucosePulseActive: boolean;
  lactosePulseActive: boolean;
  testedMutantRepressor: boolean;
  testedGlucose: boolean;
  testedLactose: boolean;
  rescued: boolean;
  transcriptionState: BossTranscriptionState;
  repressorMutantRecoils: number;
  lastPlasmidId: BossPlasmidId | null;
}

export interface LacBossActionResult {
  state: LacBossState;
  valid: boolean;
  eventCode: string;
  message: string;
}

/**
 * Máquina de estados pura para o Laboratório da Cepa Mutante #42 (Boss do Nível 1).
 * Nunca referencia document, window, HTMLElement, SVGElement ou CSS.
 */
export class LacBossEngine {
  private state: LacBossState = this.createInitialState();

  private createInitialState(): LacBossState {
    return {
      glucosePulseActive: false,
      lactosePulseActive: false,
      testedMutantRepressor: false,
      testedGlucose: false,
      testedLactose: false,
      rescued: false,
      transcriptionState: 'HIGH',
      repressorMutantRecoils: 0,
      lastPlasmidId: null,
    };
  }

  private deriveTranscription(
    rescued: boolean,
    glucose: boolean,
    lactose: boolean,
  ): BossTranscriptionState {
    if (!rescued) {
      // Cepa lacI⁻: expressa continuamente sem lactose; glicose reduz apenas para BASAL via queda de CAP-cAMP.
      return glucose ? 'BASAL' : 'HIGH';
    }
    if (!lactose) {
      return 'OFF';
    }
    return glucose ? 'BASAL' : 'HIGH';
  }

  getState(): LacBossState {
    return { ...this.state };
  }

  reset(): LacBossState {
    this.state = this.createInitialState();
    return this.getState();
  }

  testMutantRepressor(): LacBossActionResult {
    if (this.state.rescued) {
      return {
        state: this.getState(),
        valid: true,
        eventCode: 'BOSS_ALREADY_RESCUED',
        message: 'O LacI+ funcional já está ligado ao Operador (O) controlando a cepa!',
      };
    }

    this.state = {
      ...this.state,
      testedMutantRepressor: true,
      repressorMutantRecoils: this.state.repressorMutantRecoils + 1,
    };

    return {
      state: this.getState(),
      valid: false,
      eventCode: 'BOSS_LACI_RECOIL',
      message:
        'LacI* mutante ricocheteou! Ele perdeu afinidade pelo Operador (O) e não consegue bloquear a RNApol.',
    };
  }

  toggleGlucosePulse(): LacBossActionResult {
    const nextGlucose = !this.state.glucosePulseActive;
    const nextTranscription = this.deriveTranscription(
      this.state.rescued,
      nextGlucose,
      this.state.lactosePulseActive,
    );

    this.state = {
      ...this.state,
      glucosePulseActive: nextGlucose,
      testedGlucose: true,
      transcriptionState: nextTranscription,
    };

    if (!this.state.rescued) {
      return {
        state: this.getState(),
        valid: true,
        eventCode: 'BOSS_GLUCOSE_PULSE',
        message: nextGlucose
          ? 'Glicose inibiu CAP-cAMP e a transcrição caiu para BASAL — prova de que CAP e o Promotor funcionam, mas β-gal ainda NÃO desliga!'
          : 'Pulso de glicose removido: CAP-cAMP religou no sítio CAP e a produção contínua de β-gal voltou para 100%.',
      };
    }

    return {
      state: this.getState(),
      valid: true,
      eventCode: 'BOSS_GLUCOSE_PULSE',
      message: nextGlucose
        ? 'Pulso de glicose ativo: repressão catabólica operando normalmente na cepa resgatada.'
        : 'Pulso de glicose removido: CAP-cAMP pronto para atuar na presença de lactose.',
    };
  }

  toggleLactosePulse(): LacBossActionResult {
    const nextLactose = !this.state.lactosePulseActive;
    const nextTranscription = this.deriveTranscription(
      this.state.rescued,
      this.state.glucosePulseActive,
      nextLactose,
    );

    this.state = {
      ...this.state,
      lactosePulseActive: nextLactose,
      testedLactose: true,
      transcriptionState: nextTranscription,
    };

    if (!this.state.rescued) {
      return {
        state: this.getState(),
        valid: true,
        eventCode: 'BOSS_LACTOSE_PULSE',
        message: nextLactose
          ? 'Lactose adicionada: nenhuma mudança significativa — o operon continua travado em ON mesmo quando havia 0% de lactose!'
          : 'Lactose zerada novamente e a Cepa #42 continua produzindo β-gal sem parar: falta freio no Operador (O).',
      };
    }

    return {
      state: this.getState(),
      valid: true,
      eventCode: 'BOSS_LACTOSE_PULSE',
      message: nextLactose
        ? 'Lactose adicionada à cepa resgatada: alolactose soltou LacI+ e induziu o operon normalmente!'
        : 'Sem lactose, LacI+ voltou a travar o Operador (O) e desligou o operon lac!',
    };
  }

  applyRescuePlasmid(id: BossPlasmidId): LacBossActionResult {
    if (id === 'cap-plus') {
      this.state = {
        ...this.state,
        lastPlasmidId: id,
      };
      return {
        state: this.getState(),
        valid: false,
        eventCode: 'BOSS_PLASMID_WRONG',
        message:
          'CAP+ apenas reforça o controle positivo — a Cepa #42 já transcreve sem lactose, então o defeito não está no ativador CAP.',
      };
    }

    if (id === 'promoter-plus') {
      this.state = {
        ...this.state,
        lastPlasmidId: id,
      };
      return {
        state: this.getState(),
        valid: false,
        eventCode: 'BOSS_PLASMID_WRONG',
        message:
          'O Promotor (P) da Cepa #42 já funciona normalmente (a RNApol transcreve sem parar). Trocar o promotor não restaura o freio.',
      };
    }

    this.state = {
      ...this.state,
      rescued: true,
      lactosePulseActive: false,
      transcriptionState: 'OFF',
      lastPlasmidId: id,
    };

    return {
      state: this.getState(),
      valid: true,
      eventCode: 'BOSS_RESCUED',
      message:
        'Conserto bem-sucedido (ação trans)! O plasmídeo com lacI+ formou um diploide parcial (lacI−/lacI+), produziu o repressor lac funcional difusível, bloqueou o Operador (O) e desligou a expressão constitutiva!',
    };
  }
}

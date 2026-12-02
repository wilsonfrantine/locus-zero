import type { ActionFeedback, BiologicalNudge, MoleculeId, MoleculeSpec, ZoneId } from '../../core/types';
import { LAC_MOLECULE_CATALOG } from './lacData';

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

export interface LacState {
  glucoseOpen: boolean;
  lactoseOpen: boolean;
  repressorBound: boolean;       // Inicia true
  capCampBound: boolean;         // Inicia false
  rnapBound: boolean;            // Inicia false
  transcriptionRate: TranscriptionRate;
  campAvailable: boolean;        // !glucoseOpen && !endogenousGlucoseInhibition
  allolactoseAvailable: boolean; // lactoseOpen
  capCampCrafted: boolean;       // false até crafting (e limpo se glicose entrar)
  sigmaAvailable: boolean;       // true desde o início
  rnapSigmaCrafted: boolean;     // false até crafting Fator σ + RNApol
  cellHealth: number;            // 0..100 (espelho inteiro de atpReserve)
  phase: LacPhase;
  introTimerMs: number;          // 0..6500 na fase inicial de glicose
  extGlucoseLevel: number;       // 0..100 no meio extracelular
  extLactoseLevel: number;       // 0..100 no meio extracelular
  intracellularGlucose: number;  // 0..100
  atpReserve: number;            // 0..100
  endogenousGlucoseInhibition: boolean;
  laciActiveFree: boolean;       // true no desligamento após fechar lactose
  pdeAvailable: boolean;         // true quando CAP-cAMP está ligado E AC está inibida
  eiiaAvailable: boolean;        // true no surge/pico quando Canal de Lactose está aberto
  eiiaBound: boolean;            // true quando EIIA^Glc trava a permease LacY
  cycleCompleted: boolean;       // true após completar o 1º ciclo completo de ativação e desligamento
  challengeElapsedMs: number;    // 0..CHALLENGE_TARGET_MS na fase challenge
  challengeTargetMs: number;
  challengeWaveTimerMs: number;
  challengeCompleted: boolean;
  autonomousStep: number;        // 0..5
  autonomousTimerMs: number;
  discoveredIds: MoleculeId[];
  crisisMilestones: {
    repressorReleased: boolean;
    capCampBound: boolean;
    highTranscription: boolean;
    firstCycleCompleted: boolean;
    challengeCompleted: boolean;
  };
}

export interface LacTransitionResult {
  state: LacState;
  feedback: ActionFeedback;
  recordInTelemetry: boolean;
}

export interface LacTickResult {
  state: LacState;
  changed: boolean;
  feedback?: ActionFeedback;
}

const CAP_CRAFT_TARGETS = new Set<ZoneId>(['stage-craft-cap', 'pool-craft-cap', 'target-cap']);
const CAMP_CRAFT_TARGETS = new Set<ZoneId>(['stage-craft-camp', 'pool-craft-camp', 'target-camp']);
const RNAP_CRAFT_TARGETS = new Set<ZoneId>(['stage-craft-rnap', 'target-rnap']);
const SIGMA_CRAFT_TARGETS = new Set<ZoneId>(['stage-craft-sigma', 'target-sigma']);
const LACI_TARGETS = new Set<ZoneId>(['zone-operator', 'target-laci']);

/**
 * Máquina de estados biológicos 100% pura do Nível 1 (Operon lac).
 * Nunca referencia document, window, HTMLElement, SVGElement ou CSS.
 */
export class LacEngine {
  private state: LacState;

  constructor(initialDiscoveredIds: readonly MoleculeId[] = []) {
    this.state = this.createInitialState(initialDiscoveredIds);
  }

  getState(): LacState {
    return {
      ...this.state,
      discoveredIds: [...this.state.discoveredIds],
      crisisMilestones: { ...this.state.crisisMilestones },
    };
  }

  getCrisisProgressPoints(state: LacState = this.state): number {
    const m = state.crisisMilestones;
    const count =
      (m.repressorReleased ? 1 : 0) +
      (m.capCampBound ? 1 : 0) +
      (m.highTranscription ? 1 : 0) +
      (m.firstCycleCompleted ? 1 : 0) +
      (m.challengeCompleted ? 1 : 0);
    return count * 10;
  }

  getMoleculeSpecs(): MoleculeSpec[] {
    const discoveredSet = new Set(this.state.discoveredIds);
    return LAC_MOLECULE_CATALOG.map((item) => {
      let available = true;
      if (item.id === 'laci') {
        available = false;
      } else if (item.id === 'allolactose') {
        available = this.state.allolactoseAvailable;
      } else if (item.id === 'camp') {
        available = this.state.campAvailable;
      } else if (item.id === 'cap-camp') {
        available =
          this.state.capCampBound || (this.state.capCampCrafted && this.state.campAvailable);
      } else if (item.id === 'pde') {
        available =
          this.state.pdeAvailable &&
          this.state.capCampBound &&
          this.isAdenylateCyclaseInhibited();
      } else if (item.id === 'eiia') {
        available = this.state.eiiaAvailable;
      } else if (item.id === 'sigma') {
        available = this.state.sigmaAvailable && !this.state.rnapSigmaCrafted;
      } else if (item.id === 'rnap') {
        available = !this.state.rnapSigmaCrafted;
      } else if (item.id === 'rnap-sigma') {
        available = this.state.rnapSigmaCrafted;
      }

      return {
        ...item,
        discovered: discoveredSet.has(item.id),
        available,
      };
    });
  }

  discoverMolecule(moleculeId: MoleculeId): {
    state: LacState;
    newlyDiscovered: boolean;
    spec?: MoleculeSpec;
  } {
    const known = LAC_MOLECULE_CATALOG.some((item) => item.id === moleculeId);
    if (!known) {
      return { state: this.getState(), newlyDiscovered: false };
    }

    const already = this.state.discoveredIds.includes(moleculeId);
    if (!already) {
      this.state = {
        ...this.state,
        discoveredIds: [...this.state.discoveredIds, moleculeId],
      };
    }

    const spec = this.getMoleculeSpecs().find((item) => item.id === moleculeId);
    return {
      state: this.getState(),
      newlyDiscovered: !already,
      spec,
    };
  }

  skipGlucoseIntro(): LacTransitionResult {
    if (this.state.phase !== 'glucose-intro') {
      return {
        state: this.getState(),
        recordInTelemetry: false,
        feedback: {
          valid: true,
          eventCode: 'INTRO_ALREADY_DONE',
          message: 'A transição diáuxica já foi iniciada.',
        },
      };
    }

    this.state = {
      ...this.state,
      phase: 'crisis',
      introTimerMs: 6500,
      glucoseOpen: false,
      campAvailable: true,
      extGlucoseLevel: 0,
      extLactoseLevel: 100,
      intracellularGlucose: 8,
      atpReserve: 18,
      cellHealth: 18,
    };

    return {
      state: this.getState(),
      recordInTelemetry: false,
      feedback: {
        valid: true,
        eventCode: 'DIAUXIC_SHIFT',
        message:
          'A glicose externa acabou e uma onda de lactose chegou! A Adenilato Ciclase ativou o cAMP — ligue o Operon lac!',
      },
    };
  }

  getNextBiologicalNudge(state: LacState = this.state): BiologicalNudge | null {
    if (state.phase === 'autonomous' || state.phase === 'challenge') {
      return null;
    }

    if (state.phase === 'glucose-intro') {
      return {
        stepId: 'intro-glucose',
        objectiveText: 'Observando consumo preferencial de glicose...',
        biologicalReason:
          'Com glicose abundante, a Adenilato Ciclase permanece inibida e o operon lac fica desligado.',
      };
    }

    if (state.phase === 'stabilized') {
      return {
        stepId: 'stabilized-exit',
        objectiveText: 'Homeostase dominada! Avance para o Teste Final da Cepa Mutante #42.',
        biologicalReason:
          'Você manteve o equilíbrio metabólico; agora diagnostique a mutação.',
      };
    }

    if (state.phase === 'surge') {
      const doneCount =
        (!state.capCampBound ? 1 : 0) +
        (!state.lactoseOpen ? 1 : 0) +
        (state.repressorBound ? 1 : 0);
      const stepNum = Math.min(3, doneCount + 1);

      if (state.capCampBound && this.isAdenylateCyclaseInhibited(state)) {
        return {
          stepId: 'surge-pde',
          sourceId: 'pde',
          targetId: 'zone-cap',
          clueId: 'clue-shutdown-pde',
          objectiveText: `${stepNum}/3 · Use PDE para reduzir o cAMP e soltar CAP-cAMP`,
          biologicalReason:
            'Com a AC inibida, a PDE degrada o cAMP citoplasmático em AMP, deslocando o equilíbrio e dissociando CAP do DNA.',
        };
      }

      if (state.capCampBound && !this.isAdenylateCyclaseInhibited(state) && state.extGlucoseLevel > 1) {
        return {
          stepId: 'surge-glucose-inhibit-ac',
          sourceId: 'ext-glucose',
          targetId: 'channel-glucose',
          clueId: 'clue-shutdown-pde',
          objectiveText: `${stepNum}/3 · Importe glicose externa para inibir a AC e liberar PDE`,
          biologicalReason:
            'A glicose interna caiu e a AC voltou a produzir cAMP. Importe glicose externa para inibir a AC e permitir que a PDE desative CAP-cAMP.',
        };
      }

      if (state.lactoseOpen) {
        return {
          stepId: 'surge-eiia',
          sourceId: 'eiia',
          targetId: 'channel-lactose',
          clueId: 'clue-shutdown-eiia',
          objectiveText: `${stepNum}/3 · Trave o Canal de Lactose com EIIA^Glc`,
          biologicalReason:
            'A Exclusão de Indutor bloqueia a permease LacY e dissipa a alolactose.',
        };
      }

      if (!state.repressorBound) {
        return {
          stepId: 'surge-laci',
          sourceId: 'laci',
          targetId: 'zone-operator',
          clueId: 'clue-shutdown-laci',
          objectiveText: `${stepNum}/3 · Encaixe LacI no Operador (O) para poupar ATP`,
          biologicalReason:
            'Sem alolactose, LacI recupera sua forma ativa e interrompe a transcrição.',
        };
      }

      return null;
    }

    // phase === 'crisis'
    const hasExtLactose = state.extLactoseLevel > 1;
    const hasExtGlucose = state.extGlucoseLevel > 1;

    if (state.transcriptionRate === 'HIGH') {
      return {
        stepId: 'crisis-high',
        objectiveText: 'Transcrição máxima! Produzindo β-gal e acumulando glicose...',
        biologicalReason:
          'A β-galactosidase traduzida cliva lactose em glicose e galactose.',
      };
    }

    if (state.glucoseOpen) {
      return {
        stepId: 'crisis-close-glucose',
        targetId: 'channel-glucose',
        clueId: 'clue-cap',
        objectiveText: 'Feche o Canal de Glicose para reativar a produção de cAMP',
        biologicalReason:
          'A entrada de glicose inibe a Adenilato Ciclase e derruba o cAMP.',
      };
    }

    if (!state.lactoseOpen) {
      if (hasExtLactose) {
        return {
          stepId: 'crisis-lactose',
          sourceId: 'ext-lactose',
          targetId: 'channel-lactose',
          clueId: 'clue-membrane',
          objectiveText: 'Importe a lactose externa pelo Canal de Lactose',
          biologicalReason:
            'A lactose não cruza a membrana sozinha e precisa da permease LacY.',
        };
      }
      if (hasExtGlucose) {
        return {
          stepId: 'crisis-glucose-alt',
          sourceId: 'ext-glucose',
          targetId: 'channel-glucose',
          objectiveText: 'Sem lactose externa — importe a glicose disponível',
          biologicalReason:
            'Quando há glicose externa e falta lactose, a célula importa glicose diretamente.',
        };
      }
      return {
        stepId: 'crisis-no-substrate',
        objectiveText: 'Sem substrato disponível no meio externo no momento',
        biologicalReason:
          'Não há lactose nem glicose externa para transportar.',
      };
    }

    if (state.repressorBound) {
      return {
        stepId: 'crisis-allolactose',
        sourceId: 'allolactose',
        targetId: 'target-laci',
        clueId: 'clue-operator',
        objectiveText: 'Use a Alolactose para liberar o repressor LacI',
        biologicalReason:
          'A alolactose induz mudança alostérica em LacI, desocupando o Operador (O).',
      };
    }

    if (state.transcriptionRate === 'BASAL') {
      if (!hasExtLactose) {
        return {
          stepId: 'crisis-basal-no-lactose',
          objectiveText: 'Lactose externa esgotada — não há substrato para metabolizar',
          biologicalReason:
            'Sem lactose externa, ativar o controle positivo não gera glicose.',
        };
      }
      if (!state.capCampCrafted) {
        return {
          stepId: 'crisis-basal-craft-cap',
          sourceId: 'camp',
          targetId: 'cap',
          clueId: 'clue-cap',
          objectiveText: 'Transcrição basal fraca — combine cAMP + CAP',
          biologicalReason:
            'Sem controle positivo, o recrutamento da RNApol é fraco demais.',
        };
      }
      return {
        stepId: 'crisis-basal-bind-cap',
        sourceId: 'cap-camp',
        targetId: 'zone-cap',
        clueId: 'clue-cap',
        objectiveText: 'Encaixe CAP-cAMP no Sítio CAP para atingir 100%',
        biologicalReason:
          'CAP-cAMP dobra o DNA e estabiliza a RNA Polimerase no Promotor.',
      };
    }

    if (!state.capCampBound) {
      if (!hasExtLactose) {
        return null;
      }
      if (!state.capCampCrafted) {
        return {
          stepId: 'crisis-craft-cap',
          sourceId: 'camp',
          targetId: 'cap',
          clueId: 'clue-cap',
          objectiveText: 'Combine cAMP + CAP para ativar o controle positivo',
          biologicalReason:
            'A escassez de glicose acumula cAMP, que ativa a proteína CAP.',
        };
      }
      return {
        stepId: 'crisis-bind-cap',
        sourceId: 'cap-camp',
        targetId: 'zone-cap',
        clueId: 'clue-cap',
        objectiveText: 'Encaixe CAP-cAMP no Sítio CAP para dobrar o DNA',
        biologicalReason:
          'CAP-cAMP multiplica a afinidade da RNApol pelo Promotor (P).',
      };
    }

    if (!state.rnapSigmaCrafted) {
      return {
        stepId: 'crisis-craft-sigma',
        sourceId: 'sigma',
        targetId: 'rnap',
        clueId: 'clue-sigma',
        objectiveText: 'Associe o Fator σ à RNApol para reconhecer o Promotor',
        biologicalReason:
          'A subunidade σ70 confere afinidade específica pelo Promotor (P).',
      };
    }

    if (!state.rnapBound) {
      return {
        stepId: 'crisis-bind-rnap',
        sourceId: 'rnap-sigma',
        targetId: 'zone-promoter',
        clueId: 'clue-sigma',
        objectiveText: 'Leve RNApol-σ ao Promotor (P) para iniciar a transcrição',
        biologicalReason:
          'Com Operador livre e CAP-cAMP ligado, a holoenzima dispara transcrição máxima.',
      };
    }

    return null;
  }

  toggleLactoseChannel(): LacTransitionResult {
    const result = this.toggleLactoseChannelInternal();
    this.state = this.syncCrisisMilestones(this.state);
    return { ...result, state: this.getState() };
  }

  private toggleLactoseChannelInternal(): LacTransitionResult {
    if (!this.state.lactoseOpen) {
      if (this.state.extLactoseLevel <= 1) {
        return {
          state: this.getState(),
          recordInTelemetry: false,
          feedback: {
            valid: false,
            eventCode: 'NO_EXT_LACTOSE',
            message: 'Não há lactose disponível no meio externo.',
          },
        };
      }

      if (this.state.eiiaBound) {
        return {
          state: this.getState(),
          recordInTelemetry: false,
          feedback: {
            valid: false,
            eventCode: 'CHANNEL_LOCKED_EIIA',
            hintMoleculeId: 'eiia',
            message: 'A permease LacY está travada pela proteína EIIA^Glc (Exclusão de Indutor).',
          },
        };
      }

      this.state = {
        ...this.state,
        lactoseOpen: true,
        allolactoseAvailable: true,
        sigmaAvailable: true,
        laciActiveFree: false,
        eiiaAvailable:
          (this.state.phase === 'surge' ||
            (this.state.phase === 'challenge' &&
              (this.state.intracellularGlucose >= 70 || this.state.glucoseOpen))) &&
          !this.state.eiiaBound,
      };
      return {
        state: this.getState(),
        recordInTelemetry: false,
        feedback: {
          valid: true,
          eventCode: 'LACTOSE_INFLUX',
          message:
            'Canal de Lactose aberto! A β-galactosidase basal converte parte da lactose em Alolactose no citoplasma.',
        },
      };
    }

    // No surge ou challenge, fechar o canal dissipa a alolactose e libera LacI ativo para o jogador religar ao Operador
    if ((this.state.phase === 'surge' || this.state.phase === 'challenge') && !this.state.repressorBound) {
      this.state = {
        ...this.state,
        lactoseOpen: false,
        allolactoseAvailable: false,
        eiiaAvailable: false,
        laciActiveFree: true,
      };

      return {
        state: this.getState(),
        recordInTelemetry: false,
        feedback: {
          valid: true,
          eventCode: 'ALLOLACTOSE_CLEARED',
          message:
            'Canal de Lactose fechado! A alolactose se dissipou e o repressor LacI recuperou sua forma ativa — encaixe-o no Operador (O) para desligar a cadeia.',
        },
      };
    }

    // Fechar o canal cessa o suprimento de indutor e permite que LacI volte ao Operador
    const nextRepressorBound = true;
    const nextRnapBound = false;
    const derived = this.computeTranscriptionAndHealth(
      nextRepressorBound,
      this.state.capCampBound,
      nextRnapBound,
    );

    this.state = {
      ...this.state,
      lactoseOpen: false,
      allolactoseAvailable: false,
      eiiaAvailable: false,
      sigmaAvailable: true,
      repressorBound: nextRepressorBound,
      laciActiveFree: false,
      rnapBound: nextRnapBound,
      ...derived,
    };

    return {
      state: this.getState(),
      recordInTelemetry: false,
      feedback: {
        valid: true,
        eventCode: 'LACTOSE_CLOSED',
        message:
          'Canal de Lactose fechado. Sem alolactose, o repressor LacI retoma sua forma ativa e volta a bloquear o Operador.',
      },
    };
  }

  toggleGlucoseChannel(): LacTransitionResult {
    const result = this.toggleGlucoseChannelInternal();
    this.state = this.syncCrisisMilestones(this.state);
    return { ...result, state: this.getState() };
  }

  private toggleGlucoseChannelInternal(): LacTransitionResult {
    if (!this.state.glucoseOpen) {
      if (this.state.extGlucoseLevel <= 1) {
        return {
          state: this.getState(),
          recordInTelemetry: false,
          feedback: {
            valid: false,
            eventCode: 'NO_EXT_GLUCOSE',
            message: 'Não há glicose disponível no meio externo.',
          },
        };
      }

      const nextCapCampBound = false;
      const derived = this.computeTranscriptionAndHealth(
        this.state.repressorBound,
        nextCapCampBound,
        this.state.rnapBound,
      );
      const completedFirstCycle =
        this.state.phase === 'surge' &&
        !this.state.challengeCompleted &&
        this.state.repressorBound &&
        !this.state.lactoseOpen;

      this.state = {
        ...this.state,
        glucoseOpen: true,
        campAvailable: false,
        capCampCrafted: false,
        capCampBound: nextCapCampBound,
        pdeAvailable: false,
        sigmaAvailable: true,
        ...derived,
      };

      if (completedFirstCycle) {
        this.state = this.enterChallengePhase();
        return {
          state: this.getState(),
          recordInTelemetry: false,
          feedback: {
            valid: true,
            eventCode: 'CHALLENGE_STARTED',
            message:
              '1º ciclo concluído! Agora sustente a glicose na faixa ideal (35%–75%) por 40s sem setas de guia!',
          },
        };
      }

      return {
        state: this.getState(),
        recordInTelemetry: false,
        feedback: {
          valid: true,
          eventCode: 'GLUCOSE_DROP',
          message:
            'A glicose inibiu a adenilato ciclase, reduzindo o cAMP! A célula prioriza glicose e desativa o complexo CAP.',
        },
      };
    }

    const campRecovered = !this.state.endogenousGlucoseInhibition;
    this.state = {
      ...this.state,
      glucoseOpen: false,
      campAvailable: campRecovered,
      pdeAvailable: this.state.capCampBound && this.state.endogenousGlucoseInhibition,
    };

    return {
      state: this.getState(),
      recordInTelemetry: false,
      feedback: {
        valid: true,
        eventCode: 'GLUCOSE_CLOSED',
        message: campRecovered
          ? 'Canal de Glicose fechado. A adenilato ciclase volta a produzir cAMP no citoplasma.'
          : 'Canal de Glicose fechado, mas a glicose produzida internamente ainda mantém a adenilato ciclase inibida.',
      },
    };
  }

  applyMolecule(moleculeId: MoleculeId, targetZoneId: ZoneId): LacTransitionResult {
    const result = this.applyMoleculeInternal(moleculeId, targetZoneId);
    this.state = this.syncCrisisMilestones(this.state);
    return { ...result, state: this.getState() };
  }

  private applyMoleculeInternal(moleculeId: MoleculeId, targetZoneId: ZoneId): LacTransitionResult {
    // 0. Ativação e bloqueio de canais por contato com molécula
    if (moleculeId === 'eiia' && targetZoneId === 'channel-lactose') {
      if (!this.state.lactoseOpen && this.state.eiiaBound) {
        return {
          state: this.getState(),
          recordInTelemetry: false,
          feedback: {
            valid: true,
            eventCode: 'EIIA_ALREADY_BOUND',
            message: 'A proteína EIIA^Glc já está bloqueando o Canal de Lactose.',
          },
        };
      }

      const nextLaciActiveFree = !this.state.repressorBound;
      const completedFirstCycle =
        this.state.phase === 'surge' &&
        !this.state.challengeCompleted &&
        this.state.repressorBound &&
        !this.state.capCampBound;

      this.state = {
        ...this.state,
        lactoseOpen: false,
        allolactoseAvailable: false,
        eiiaAvailable: false,
        eiiaBound: true,
        laciActiveFree: nextLaciActiveFree,
      };

      if (completedFirstCycle) {
        this.state = this.enterChallengePhase();
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: true,
            eventCode: 'CHALLENGE_STARTED',
            message:
              '1º ciclo concluído! Agora sustente a glicose na faixa ideal (35%–75%) por 40s sem setas de guia!',
          },
        };
      }

      return {
        state: this.getState(),
        recordInTelemetry: true,
        feedback: {
          valid: true,
          eventCode: 'INDUCER_EXCLUSION',
          message:
            'Exclusão de Indutor! EIIA^Glc bloqueou fisicamente o Canal de Lactose e a alolactose se dissipou. Agora encaixe LacI no Operador (O)!',
        },
      };
    }

    if (moleculeId === 'ext-lactose' && targetZoneId === 'channel-lactose') {
      if (this.state.eiiaBound) {
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: false,
            eventCode: 'CHANNEL_LOCKED_EIIA',
            hintMoleculeId: 'eiia',
            message: 'A permease LacY está bloqueada pela proteína EIIA^Glc (Exclusão de Indutor).',
          },
        };
      }
      if (this.state.lactoseOpen) {
        return {
          state: this.getState(),
          recordInTelemetry: false,
          feedback: {
            valid: true,
            eventCode: 'LACTOSE_ALREADY_OPEN',
            message: 'O Canal de Lactose já está aberto e a β-galactosidase basal continua gerando Alolactose.',
          },
        };
      }
      return this.toggleLactoseChannel();
    }

    if (moleculeId === 'ext-glucose' && targetZoneId === 'channel-glucose') {
      if (this.state.glucoseOpen) {
        return {
          state: this.getState(),
          recordInTelemetry: false,
          feedback: {
            valid: true,
            eventCode: 'GLUCOSE_ALREADY_OPEN',
            message: 'O Canal de Glicose já está ativo, mantendo a adenilato ciclase inibida.',
          },
        };
      }
      return this.toggleGlucoseChannel();
    }

    // 1. Crafting simétrico cAMP <-> CAP (no palco ou no Pool Molecular)
    const isCampOnCap = moleculeId === 'camp' && CAP_CRAFT_TARGETS.has(targetZoneId);
    const isCapOnCamp = moleculeId === 'cap' && CAMP_CRAFT_TARGETS.has(targetZoneId);

    if (isCampOnCap || isCapOnCamp) {
      if (this.state.glucoseOpen || !this.state.campAvailable) {
        const endogenousBlocked = this.state.endogenousGlucoseInhibition && !this.state.glucoseOpen;
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: false,
            eventCode: 'LOW_CAMP',
            hintMoleculeId: 'camp',
            message: endogenousBlocked
              ? 'A glicose acumulada no citoplasma inibiu a adenilato ciclase e reduziu o cAMP! Desligue o operon lac para restabelecer a homeostase.'
              : 'Concentração insuficiente de cAMP: feche o Canal de Glicose para reativar a adenilato ciclase.',
          },
        };
      }

      if (this.state.capCampCrafted) {
        return {
          state: this.getState(),
          recordInTelemetry: false,
          feedback: {
            valid: true,
            eventCode: 'COMPLEX_ALREADY_FORMED',
            message: 'O complexo CAP-cAMP já está montado e pronto para encaixar no Sítio CAP.',
          },
        };
      }

      const discoveredIds = this.state.discoveredIds.includes('cap-camp')
        ? this.state.discoveredIds
        : [...this.state.discoveredIds, 'cap-camp'];

      this.state = {
        ...this.state,
        capCampCrafted: true,
        discoveredIds,
      };

      return {
        state: this.getState(),
        recordInTelemetry: true,
        feedback: {
          valid: true,
          eventCode: 'COMPLEX_FORMED',
          message:
            'Complexo CAP-cAMP ativado! Agora ele possui afinidade pelo sítio CAP no DNA.',
        },
      };
    }

    // 2. Mudança alostérica: Alolactose sobre LacI / Operador
    if (moleculeId === 'allolactose' && LACI_TARGETS.has(targetZoneId)) {
      if (!this.state.allolactoseAvailable) {
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: false,
            eventCode: 'NO_ALLOLACTOSE',
            hintMoleculeId: 'allolactose',
            message: 'Abra o Canal de Lactose para gerar Alolactose no citoplasma.',
          },
        };
      }

      if (!this.state.repressorBound) {
        return {
          state: this.getState(),
          recordInTelemetry: false,
          feedback: {
            valid: true,
            eventCode: 'REPRESSOR_ALREADY_DETACHED',
            message: 'O repressor LacI já se soltou do Operador.',
          },
        };
      }

      const nextRepressorBound = false;
      const nextRnapBound = this.state.rnapBound || this.state.rnapSigmaCrafted;
      const autoRecruited = nextRnapBound && !this.state.rnapBound;
      const derived = this.computeTranscriptionAndHealth(
        nextRepressorBound,
        this.state.capCampBound,
        nextRnapBound,
      );

      this.state = {
        ...this.state,
        repressorBound: nextRepressorBound,
        rnapBound: nextRnapBound,
        ...derived,
      };

      if (autoRecruited) {
        if (derived.transcriptionRate === 'HIGH') {
          return {
            state: this.getState(),
            recordInTelemetry: true,
            feedback: {
              valid: true,
              eventCode: 'TRANSCRIPTION_HIGH',
              message:
                'Alosteria! A alolactose soltou o LacI e a RNApol-σ70 engatou no Promotor para transcrição máxima (100%)!',
            },
          };
        }

        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: true,
            eventCode: 'TRANSCRIPTION_BASAL',
            hintMoleculeId: 'cap',
            message:
              'Alosteria! LacI soltou o Operador e a RNApol-σ70 iniciou transcrição basal (insuficiente sem CAP-cAMP).',
          },
        };
      }

      return {
        state: this.getState(),
        recordInTelemetry: true,
        feedback: {
          valid: true,
          eventCode: 'ALLOSTERIC_SHIFT',
          message:
            'Alosteria! A alolactose mudou a conformação do LacI, liberando o Operador.',
        },
      };
    }

    // 3. Ligação do complexo ativo CAP-cAMP no Sítio CAP
    if (moleculeId === 'cap-camp' && targetZoneId === 'zone-cap') {
      if (this.state.capCampBound) {
        return {
          state: this.getState(),
          recordInTelemetry: false,
          feedback: {
            valid: true,
            eventCode: 'CAP_ALREADY_BOUND',
            message: 'O complexo CAP-cAMP já está encaixado no Sítio CAP.',
          },
        };
      }

      if (this.state.glucoseOpen || !this.state.campAvailable || !this.state.capCampCrafted) {
        const endogenousBlocked = this.state.endogenousGlucoseInhibition && !this.state.glucoseOpen;
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: false,
            eventCode: 'LOW_CAMP',
            hintMoleculeId: 'camp',
            message: endogenousBlocked
              ? 'Com a célula cheia de glicose interna, o cAMP caiu e o complexo CAP-cAMP não se forma mais. Desligue o operon lac.'
              : 'Sem cAMP disponível, o complexo CAP-cAMP se desfaz. Feche o Canal de Glicose e refaça o complexo.',
          },
        };
      }

      if (this.state.capCampBound) {
        return {
          state: this.getState(),
          recordInTelemetry: false,
          feedback: {
            valid: true,
            eventCode: 'CAP_ALREADY_BOUND',
            message: 'O complexo CAP-cAMP já está encaixado no Sítio CAP.',
          },
        };
      }

      const nextCapCampBound = true;
      const derived = this.computeTranscriptionAndHealth(
        this.state.repressorBound,
        nextCapCampBound,
        this.state.rnapBound,
      );

      this.state = {
        ...this.state,
        capCampBound: nextCapCampBound,
        sigmaAvailable: true,
        ...derived,
      };

      if (derived.transcriptionRate === 'HIGH') {
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: true,
            eventCode: 'TRANSCRIPTION_HIGH',
            message:
              'Transcrição máxima (100%)! CAP-cAMP estabilizou a RNApol nos genes lacZ, lacY e lacA.',
          },
        };
      }

      return {
        state: this.getState(),
        recordInTelemetry: true,
        feedback: {
          valid: true,
          eventCode: 'CAP_CAMP_BOUND',
          message:
            'CAP-cAMP encaixado no Sítio CAP! O Promotor agora recruta a RNApol com alta eficiência.',
        },
      };
    }

    // 3b. Crafting simétrico Fator σ <-> RNApol central -> Holoenzima RNApol-σ
    const isSigmaOnRnap = moleculeId === 'sigma' && RNAP_CRAFT_TARGETS.has(targetZoneId);
    const isRnapOnSigma = moleculeId === 'rnap' && SIGMA_CRAFT_TARGETS.has(targetZoneId);

    if (isSigmaOnRnap || isRnapOnSigma) {
      if (!this.state.sigmaAvailable) {
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: false,
            eventCode: 'SIGMA_NOT_READY',
            hintMoleculeId: 'sigma',
            message: 'O Fator σ só fica disponível após abrir o Canal de Lactose e ligar CAP-cAMP ao DNA.',
          },
        };
      }

      if (this.state.rnapSigmaCrafted) {
        return {
          state: this.getState(),
          recordInTelemetry: false,
          feedback: {
            valid: true,
            eventCode: 'RNAP_SIGMA_ALREADY_FORMED',
            message: 'A holoenzima RNApol-σ já está montada e pronta para reconhecer o Promotor (P).',
          },
        };
      }

      const discoveredIds = this.state.discoveredIds.includes('rnap-sigma')
        ? this.state.discoveredIds
        : [...this.state.discoveredIds, 'rnap-sigma'];

      if (this.state.repressorBound) {
        this.state = {
          ...this.state,
          rnapSigmaCrafted: true,
          rnapBound: false,
          discoveredIds,
        };

        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: true,
            eventCode: 'RNAP_SIGMA_BUMPED',
            hintMoleculeId: 'laci',
            message:
              'Holoenzima RNApol-σ70 montada! Ela se dirigiu ao Promotor (P), mas colidiu com o repressor LacI no Operador.',
          },
        };
      }

      const nextRnapBound = true;
      const derived = this.computeTranscriptionAndHealth(
        false,
        this.state.capCampBound,
        nextRnapBound,
      );

      this.state = {
        ...this.state,
        rnapSigmaCrafted: true,
        rnapBound: nextRnapBound,
        discoveredIds,
        ...derived,
      };

      if (derived.transcriptionRate === 'HIGH') {
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: true,
            eventCode: 'TRANSCRIPTION_HIGH',
            message:
              'Holoenzima RNApol-σ70 montada! Ela reconheceu o Promotor (P) e disparou transcrição máxima (100%)!',
          },
        };
      }

      return {
        state: this.getState(),
        recordInTelemetry: true,
        feedback: {
          valid: true,
          eventCode: 'TRANSCRIPTION_BASAL',
          hintMoleculeId: 'cap',
          message:
            'Holoenzima RNApol-σ70 montada! Ela foi ao Promotor (P) e iniciou transcrição basal (fraca sem CAP-cAMP).',
        },
      };
    }

    // 4. Recrutamento da RNApol no Promotor (exige Fator σ)
    if (moleculeId === 'rnap' && targetZoneId === 'zone-promoter') {
      return {
        state: this.getState(),
        recordInTelemetry: true,
        feedback: {
          valid: false,
          eventCode: 'RNAP_NEEDS_SIGMA',
          hintMoleculeId: 'sigma',
          message: 'A RNApol central não reconhece o Promotor sozinha! Associe-a ao Fator σ primeiro.',
        },
      };
    }

    if (moleculeId === 'rnap-sigma' && targetZoneId === 'zone-promoter') {
      if (this.state.repressorBound) {
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: false,
            eventCode: 'BUMP_REPRESSOR',
            hintMoleculeId: 'laci',
            message:
              'Bloqueio físico! O repressor LacI impede a passagem da RNApol-σ.',
          },
        };
      }

      const nextRnapBound = true;
      const derived = this.computeTranscriptionAndHealth(
        this.state.repressorBound,
        this.state.capCampBound,
        nextRnapBound,
      );

      this.state = {
        ...this.state,
        rnapBound: nextRnapBound,
        ...derived,
      };

      if (derived.transcriptionRate === 'HIGH') {
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: true,
            eventCode: 'TRANSCRIPTION_HIGH',
            message:
              'Transcrição máxima (100%)! Síntese acelerada de mRNA policistrônico (lacZ, lacY, lacA).',
          },
        };
      }

      return {
        state: this.getState(),
        recordInTelemetry: true,
        feedback: {
          valid: true,
          eventCode: 'TRANSCRIPTION_BASAL',
          hintMoleculeId: 'cap',
          message:
            'Transcrição basal (muito baixa). Sem glicose, a célula precisa de um ativador para recrutar a RNApol com eficiência.',
        },
      };
    }

    // 5. Rejeições didáticas específicas
    if (moleculeId === 'cap' && targetZoneId === 'zone-cap') {
      return {
        state: this.getState(),
        recordInTelemetry: true,
        feedback: {
          valid: false,
          eventCode: 'CAP_INACTIVE',
          hintMoleculeId: 'camp',
          message:
            'A proteína CAP sozinha está fechada e não consegue abraçar o DNA. Combine-a com cAMP para abrir sua conformação ativa.',
        },
      };
    }

    if (moleculeId === 'camp' && targetZoneId === 'zone-cap') {
      return {
        state: this.getState(),
        recordInTelemetry: true,
        feedback: {
          valid: false,
          eventCode: 'CAMP_NEEDS_CAP',
          hintMoleculeId: 'cap',
          message:
            'O cAMP não se liga diretamente ao DNA. Arraste-o sobre a proteína CAP para formar o ativador.',
        },
      };
    }

    if ((moleculeId === 'rnap' || moleculeId === 'rnap-sigma') && targetZoneId === 'zone-operator') {
      return {
        state: this.getState(),
        recordInTelemetry: true,
        feedback: {
          valid: false,
          eventCode: 'WRONG_SITE_RNAP',
          hintMoleculeId: 'rnap',
          message: 'A RNA Polimerase reconhece o Promotor (P), não diretamente o Operador (O).',
        },
      };
    }

    // 4a. Desligamento ativo do controle positivo: Fosfodiesterase (PDE) degrada cAMP em AMP (somente se AC inibida)
    if (moleculeId === 'pde' && (targetZoneId === 'zone-cap' || targetZoneId === 'target-cap-camp')) {
      if (!this.state.capCampBound) {
        return {
          state: this.getState(),
          recordInTelemetry: false,
          feedback: {
            valid: true,
            eventCode: 'PDE_ALREADY_CLEAVED',
            message: 'O complexo CAP-cAMP já foi desativado no Sítio CAP.',
          },
        };
      }

      if (!this.isAdenylateCyclaseInhibited()) {
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: false,
            eventCode: 'AC_STILL_ACTIVE',
            hintMoleculeId: 'pde',
            message:
              'A Adenilato Ciclase ainda está ativa produzindo cAMP! Só é possível desmontar CAP-cAMP quando a AC estiver inibida por glicose.',
          },
        };
      }

      const nextCapCampBound = false;
      const derived = this.computeTranscriptionAndHealth(
        this.state.repressorBound,
        nextCapCampBound,
        this.state.rnapBound,
      );

      const completedFirstCycle =
        this.state.phase === 'surge' &&
        !this.state.challengeCompleted &&
        this.state.repressorBound &&
        !this.state.lactoseOpen;

      this.state = {
        ...this.state,
        capCampBound: nextCapCampBound,
        capCampCrafted: false,
        campAvailable: false,
        pdeAvailable: false,
        ...derived,
      };

      if (completedFirstCycle) {
        this.state = this.enterChallengePhase();
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: true,
            eventCode: 'CHALLENGE_STARTED',
            message:
              '1º ciclo concluído! Agora sustente a glicose na faixa ideal (35%–75%) por 40s sem setas de guia!',
          },
        };
      }

      return {
        state: this.getState(),
        recordInTelemetry: true,
        feedback: {
          valid: true,
          eventCode: 'PDE_CLEAVED',
          message:
            'A PDE degradou o cAMP citoplasmático em AMP — com o equilíbrio deslocado, CAP-cAMP soltou-se do DNA! Agora feche o Canal de Lactose e encaixe LacI no Operador (O).',
        },
      };
    }

    // 4b. Desligamento ativo: religação do repressor LacI ao Operador (O)
    if (moleculeId === 'laci' && targetZoneId === 'zone-operator') {
      if (this.state.repressorBound) {
        return {
          state: this.getState(),
          recordInTelemetry: false,
          feedback: {
            valid: true,
            eventCode: 'REPRESSOR_ALREADY_BOUND',
            message: 'O repressor LacI já está bloqueando o Operador (O).',
          },
        };
      }

      if (this.state.lactoseOpen) {
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: false,
            eventCode: 'LACI_STILL_INHIBITED',
            hintMoleculeId: 'allolactose',
            message: 'Enquanto o Canal de Lactose estiver aberto, a Alolactose mantém o LacI inativo. Feche o canal primeiro.',
          },
        };
      }

      const completedFirstCycle =
        this.state.phase === 'surge' &&
        !this.state.challengeCompleted &&
        !this.state.capCampBound;

      this.state = {
        ...this.state,
        repressorBound: true,
        laciActiveFree: false,
        rnapBound: false,
        transcriptionRate: 'NONE',
      };

      if (completedFirstCycle) {
        this.state = this.enterChallengePhase();
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: true,
            eventCode: 'CHALLENGE_STARTED',
            message:
              '1º ciclo concluído! Agora sustente a glicose na faixa ideal (35%–75%) por 40s sem setas de guia!',
          },
        };
      }

      if (this.state.phase === 'surge' && this.state.capCampBound) {
        return {
          state: this.getState(),
          recordInTelemetry: true,
          feedback: {
            valid: true,
            eventCode: 'LACTOSE_CLOSED',
            message:
              'Operador bloqueado pelo repressor LacI! Agora use a Fosfodiesterase (PDE) para reduzir o cAMP citoplasmático e soltar CAP-cAMP.',
          },
        };
      }

      return {
        state: this.getState(),
        recordInTelemetry: true,
        feedback: {
          valid: true,
          eventCode: 'LACTOSE_CLOSED',
          message: 'O repressor LacI voltou ao Operador (O), bloqueando a RNA Polimerase.',
        },
      };
    }

    return {
      state: this.getState(),
      recordInTelemetry: true,
      feedback: {
        valid: false,
        eventCode: 'WRONG_TARGET',
        hintMoleculeId: moleculeId,
        message: 'Ligação incompatível: observe a conformação da proteína e a função de cada região do DNA.',
      },
    };
  }

  setAutonomousMode(enabled: boolean): LacTransitionResult {
    if (enabled) {
      this.state = {
        ...this.state,
        phase: 'autonomous',
        autonomousStep: 0,
        autonomousTimerMs: 0,
      };
      const feedback = this.applyAutonomousStep(0);
      return {
        state: this.getState(),
        recordInTelemetry: false,
        feedback: {
          valid: true,
          eventCode: 'AUTONOMOUS_STARTED',
          message:
            feedback?.message ??
            'Modo Célula Autônoma ativado: observe o Operon lac ligar e desligar automaticamente em resposta ao ambiente.',
        },
      };
    }

    this.state = {
      ...this.state,
      phase: 'stabilized',
      cycleCompleted: true,
      challengeCompleted: true,
      challengeElapsedMs: this.state.challengeTargetMs,
      lactoseOpen: false,
      glucoseOpen: false,
      repressorBound: true,
      laciActiveFree: false,
      allolactoseAvailable: false,
      capCampCrafted: false,
      capCampBound: false,
      rnapBound: false,
      transcriptionRate: 'NONE',
      endogenousGlucoseInhibition: true,
      campAvailable: false,
      pdeAvailable: false,
      eiiaAvailable: false,
      eiiaBound: true,
      extGlucoseLevel: 0,
      extLactoseLevel: 15,
      intracellularGlucose: 85,
      atpReserve: 100,
      cellHealth: 100,
      autonomousStep: 0,
      autonomousTimerMs: 0,
    };

    return {
      state: this.getState(),
      recordInTelemetry: false,
      feedback: {
        valid: true,
        eventCode: 'AUTONOMOUS_STOPPED',
        message: 'Modo Autônomo pausado. Controle manual restaurado.',
      },
    };
  }

  tick(dtMs: number): LacTickResult {
    const result = this.tickInternal(dtMs);
    const synced = this.syncCrisisMilestones(this.state);
    const milestonesChanged =
      synced.crisisMilestones.repressorReleased !== this.state.crisisMilestones.repressorReleased ||
      synced.crisisMilestones.capCampBound !== this.state.crisisMilestones.capCampBound ||
      synced.crisisMilestones.highTranscription !== this.state.crisisMilestones.highTranscription ||
      synced.crisisMilestones.firstCycleCompleted !== this.state.crisisMilestones.firstCycleCompleted ||
      synced.crisisMilestones.challengeCompleted !== this.state.crisisMilestones.challengeCompleted;
    this.state = synced;
    return {
      ...result,
      changed: result.changed || milestonesChanged,
      state: this.getState(),
    };
  }

  private tickInternal(dtMs: number): LacTickResult {
    const clampedMs = Math.max(0, Math.min(dtMs, 1000));
    if (clampedMs === 0) {
      return { state: this.getState(), changed: false };
    }
    const dtSec = clampedMs / 1000;

    if (this.state.phase === 'stabilized') {
      const nextExtGlucose = this.state.glucoseOpen
        ? Math.max(0, this.state.extGlucoseLevel - 9.5 * dtSec)
        : this.state.extGlucoseLevel;
      const nextGlucoseOpen = this.state.glucoseOpen && nextExtGlucose > 1;
      const changed =
        nextGlucoseOpen !== this.state.glucoseOpen ||
        Math.round(nextExtGlucose) !== Math.round(this.state.extGlucoseLevel);

      this.state = {
        ...this.state,
        glucoseOpen: nextGlucoseOpen,
        extGlucoseLevel: nextExtGlucose,
      };
      return { state: this.getState(), changed };
    }

    if (this.state.phase === 'challenge') {
      const prevWaveMs = this.state.challengeWaveTimerMs;
      const nextWaveMs = prevWaveMs + clampedMs;
      const prevCycle = prevWaveMs % 32_000;
      const nextCycle = nextWaveMs % 32_000;

      const glucoseDecayExt = this.state.glucoseOpen
        ? 10.5
        : nextCycle >= 19_000 && nextCycle < 26_000
          ? 6.0
          : 2.6;
      let nextExtGlucose = Math.max(0, this.state.extGlucoseLevel - glucoseDecayExt * dtSec);
      let nextExtLactose = this.state.extLactoseLevel;

      if (prevCycle < 11_000 && nextCycle >= 11_000) {
        nextExtGlucose = Math.max(nextExtGlucose, 85);
        nextExtLactose = Math.min(nextExtLactose, 18);
      }
      if (prevCycle < 19_000 && nextCycle >= 19_000) {
        nextExtLactose = Math.max(nextExtLactose, 95);
      }
      if (prevCycle < 26_000 && nextCycle >= 26_000) {
        nextExtGlucose = Math.max(nextExtGlucose, 50);
      }
      if (nextCycle < prevCycle) {
        nextExtLactose = Math.max(nextExtLactose, 92);
      }

      const nextGlucoseOpen = this.state.glucoseOpen && nextExtGlucose > 1;
      const glucoseInflux = nextGlucoseOpen ? 14.5 * (nextExtGlucose / 100) : 0;

      if (this.state.lactoseOpen) {
        const lactDrain =
          this.state.transcriptionRate === 'HIGH'
            ? 3.6
            : this.state.transcriptionRate === 'BASAL'
              ? 1.4
              : 0.6;
        nextExtLactose = Math.max(0, nextExtLactose - lactDrain * dtSec);
      } else if (nextCycle >= 26_000) {
        nextExtLactose = Math.max(0, nextExtLactose - 2.2 * dtSec);
      }

      if (nextExtLactose <= 4 && nextExtGlucose <= 4) {
        nextExtLactose = Math.min(55, nextExtLactose + 12 * dtSec);
      }

      const nextLactoseOpen = this.state.lactoseOpen && nextExtLactose > 1;
      const nextAllolactoseAvailable = nextLactoseOpen;
      const nextLaciActiveFree =
        this.state.laciActiveFree ||
        (this.state.lactoseOpen && !nextLactoseOpen && !this.state.repressorBound);

      const lactoseFactor = nextLactoseOpen ? nextExtLactose / 100 : 0;
      const lactoseProduction =
        this.state.transcriptionRate === 'HIGH'
          ? 13.4 * lactoseFactor
          : this.state.transcriptionRate === 'BASAL'
            ? 2.2 * lactoseFactor
            : 0;

      const nextGlucose = Math.max(
        5,
        Math.min(
          98,
          this.state.intracellularGlucose + (glucoseInflux + lactoseProduction - 4.4) * dtSec,
        ),
      );

      const inIdeal = nextGlucose >= IDEAL_GLUCOSE_MIN && nextGlucose <= IDEAL_GLUCOSE_MAX;
      const nextAtp = inIdeal
        ? Math.min(100, this.state.atpReserve + 3.0 * dtSec)
        : Math.max(20, this.state.atpReserve - 2.2 * dtSec);

      let nextEndogenous = this.state.endogenousGlucoseInhibition;
      let nextCampAvailable = this.state.campAvailable;
      let nextEiiaBound = this.state.eiiaBound;
      if (nextGlucose >= 68 || nextGlucoseOpen) {
        nextEndogenous = true;
        nextCampAvailable = false;
      } else if (!nextGlucoseOpen && nextGlucose <= 35) {
        nextEndogenous = false;
        nextCampAvailable = true;
        nextEiiaBound = false;
      } else if (!nextGlucoseOpen && !nextEndogenous) {
        nextCampAvailable = true;
      }

      const acInhibited = nextGlucoseOpen || nextEndogenous;
      const nextPdeAvailable = this.state.capCampBound && acInhibited;
      const nextEiiaAvailable =
        nextLactoseOpen && !nextEiiaBound && (nextGlucose >= 65 || nextGlucoseOpen);

      const nextElapsed = inIdeal
        ? Math.min(this.state.challengeTargetMs, this.state.challengeElapsedMs + clampedMs)
        : this.state.challengeElapsedMs;

      if (nextElapsed >= this.state.challengeTargetMs) {
        this.state = {
          ...this.state,
          phase: 'stabilized',
          challengeCompleted: true,
          challengeElapsedMs: this.state.challengeTargetMs,
          challengeWaveTimerMs: nextWaveMs,
          glucoseOpen: nextGlucoseOpen,
          lactoseOpen: nextLactoseOpen,
          allolactoseAvailable: nextAllolactoseAvailable,
          laciActiveFree: nextLaciActiveFree,
          extGlucoseLevel: nextExtGlucose,
          extLactoseLevel: nextExtLactose,
          intracellularGlucose: nextGlucose,
          atpReserve: 100,
          cellHealth: 100,
          endogenousGlucoseInhibition: nextEndogenous,
          campAvailable: nextCampAvailable,
          pdeAvailable: nextPdeAvailable,
          eiiaAvailable: nextEiiaAvailable,
          eiiaBound: nextEiiaBound,
        };
        return {
          state: this.getState(),
          changed: true,
          feedback: {
            valid: true,
            eventCode: 'CHALLENGE_COMPLETED',
            message: 'Homeostase sustentada por 40s! Desafio Final (Boss) liberado!',
          },
        };
      }

      const changed =
        nextGlucoseOpen !== this.state.glucoseOpen ||
        nextLactoseOpen !== this.state.lactoseOpen ||
        nextLaciActiveFree !== this.state.laciActiveFree ||
        nextEndogenous !== this.state.endogenousGlucoseInhibition ||
        nextCampAvailable !== this.state.campAvailable ||
        nextPdeAvailable !== this.state.pdeAvailable ||
        nextEiiaAvailable !== this.state.eiiaAvailable ||
        nextEiiaBound !== this.state.eiiaBound ||
        Math.round(nextExtGlucose) !== Math.round(this.state.extGlucoseLevel) ||
        Math.round(nextExtLactose) !== Math.round(this.state.extLactoseLevel) ||
        Math.round(nextGlucose) !== Math.round(this.state.intracellularGlucose) ||
        Math.round(nextAtp) !== Math.round(this.state.atpReserve) ||
        Math.floor(nextElapsed / 200) !== Math.floor(this.state.challengeElapsedMs / 200);

      this.state = {
        ...this.state,
        challengeElapsedMs: nextElapsed,
        challengeWaveTimerMs: nextWaveMs,
        glucoseOpen: nextGlucoseOpen,
        lactoseOpen: nextLactoseOpen,
        allolactoseAvailable: nextAllolactoseAvailable,
        laciActiveFree: nextLaciActiveFree,
        extGlucoseLevel: nextExtGlucose,
        extLactoseLevel: nextExtLactose,
        intracellularGlucose: nextGlucose,
        atpReserve: nextAtp,
        cellHealth: Math.round(nextAtp),
        endogenousGlucoseInhibition: nextEndogenous,
        campAvailable: nextCampAvailable,
        pdeAvailable: nextPdeAvailable,
        eiiaAvailable: nextEiiaAvailable,
        eiiaBound: nextEiiaBound,
      };
      return { state: this.getState(), changed };
    }

    if (this.state.phase === 'autonomous') {
      let nextTimer = this.state.autonomousTimerMs + clampedMs;
      let nextStep = this.state.autonomousStep;
      let feedback: ActionFeedback | undefined;

      if (nextTimer >= 6500) {
        nextTimer -= 6500;
        nextStep = (nextStep + 1) % 6;
        this.state = {
          ...this.state,
          autonomousStep: nextStep,
          autonomousTimerMs: nextTimer,
        };
        feedback = this.applyAutonomousStep(nextStep);
        return { state: this.getState(), changed: true, feedback };
      }

      let nextGlucose = this.state.intracellularGlucose;
      let nextAtp = this.state.atpReserve;
      if (nextStep === 3) {
        nextGlucose = Math.min(90, nextGlucose + 12 * dtSec);
        nextAtp = Math.min(92, nextAtp + 8.5 * dtSec);
      } else if (nextStep === 4) {
        nextGlucose = Math.max(85, nextGlucose - 1.5 * dtSec);
        nextAtp = Math.max(76, nextAtp - 2.2 * dtSec);
      }

      const changed =
        Math.abs(nextGlucose - this.state.intracellularGlucose) > 0.05 ||
        Math.abs(nextAtp - this.state.atpReserve) > 0.05;

      this.state = {
        ...this.state,
        autonomousTimerMs: nextTimer,
        intracellularGlucose: nextGlucose,
        atpReserve: nextAtp,
        cellHealth: Math.round(nextAtp),
      };
      return { state: this.getState(), changed };
    }

    if (this.state.phase === 'glucose-intro') {
      const nextIntroMs = this.state.introTimerMs + clampedMs;
      const nextExtGlucose = Math.max(0, this.state.extGlucoseLevel - (100 / 6.5) * dtSec);
      const glucoseInflux = 16.5 * (nextExtGlucose / 100);
      const nextGlucose = Math.max(
        12,
        Math.min(95, this.state.intracellularGlucose + (glucoseInflux - 18.5) * dtSec),
      );
      const nextAtp = Math.max(
        22,
        Math.min(92, this.state.atpReserve + (glucoseInflux - 17.5) * dtSec),
      );

      if (nextIntroMs >= 6500) {
        this.state = {
          ...this.state,
          phase: 'crisis',
          introTimerMs: nextIntroMs,
          glucoseOpen: false,
          campAvailable: true,
          extGlucoseLevel: 0,
          extLactoseLevel: 100,
          intracellularGlucose: 8,
          atpReserve: 18,
          cellHealth: 18,
        };
        return {
          state: this.getState(),
          changed: true,
          feedback: {
            valid: true,
            eventCode: 'DIAUXIC_SHIFT',
            message:
              'A glicose externa acabou e uma onda de lactose chegou! A Adenilato Ciclase ativou o cAMP — ligue o Operon lac!',
          },
        };
      }

      const changed =
        Math.round(nextExtGlucose) !== Math.round(this.state.extGlucoseLevel) ||
        Math.round(nextGlucose) !== Math.round(this.state.intracellularGlucose) ||
        Math.round(nextAtp) !== Math.round(this.state.atpReserve);

      this.state = {
        ...this.state,
        introTimerMs: nextIntroMs,
        extGlucoseLevel: nextExtGlucose,
        intracellularGlucose: nextGlucose,
        atpReserve: nextAtp,
        cellHealth: Math.round(nextAtp),
      };
      return { state: this.getState(), changed };
    }

    if (this.state.phase === 'crisis') {
      const nextExtGlucose = this.state.glucoseOpen
        ? Math.max(0, this.state.extGlucoseLevel - 9.5 * dtSec)
        : this.state.extGlucoseLevel;
      const nextGlucoseOpen = this.state.glucoseOpen && nextExtGlucose > 0.5;
      const glucoseChannelInflux = nextGlucoseOpen ? 12.5 * (nextExtGlucose / 100) : 0;

      let nextExtLactose = this.state.extLactoseLevel;
      const lactoseFactor = this.state.lactoseOpen ? nextExtLactose / 100 : 0;

      let nextGlucose = this.state.intracellularGlucose;
      let nextAtp = this.state.atpReserve;
      let nextEndogenous = this.state.endogenousGlucoseInhibition;
      let nextCampAvailable = this.state.campAvailable;

      if (this.state.transcriptionRate === 'HIGH') {
        if (this.state.lactoseOpen) {
          nextExtLactose = Math.max(0, nextExtLactose - 2.0 * dtSec);
        }
        const lactoseProduction = 13.5 * lactoseFactor;
        nextGlucose = Math.max(
          5,
          Math.min(100, nextGlucose + (glucoseChannelInflux + lactoseProduction - 2.6) * dtSec),
        );
        nextAtp = Math.max(
          12,
          Math.min(92, nextAtp + (glucoseChannelInflux * 0.7 + lactoseProduction * 0.8 - 1.5) * dtSec),
        );

        if (nextGlucose >= 85) {
          this.state = {
            ...this.state,
            phase: 'surge',
            glucoseOpen: nextGlucoseOpen,
            extGlucoseLevel: nextExtGlucose,
            intracellularGlucose: nextGlucose,
            atpReserve: nextAtp,
            cellHealth: Math.round(nextAtp),
            endogenousGlucoseInhibition: true,
            campAvailable: false,
            pdeAvailable: this.state.capCampBound,
            eiiaAvailable: this.state.lactoseOpen && !this.state.eiiaBound,
            extLactoseLevel: Math.min(nextExtLactose, 55),
          };
          return {
            state: this.getState(),
            changed: true,
            feedback: {
              valid: true,
              eventCode: 'HOMEOSTASIS_SURGE',
              message:
                'Virada de homeostase! A glicose acumulou (inibindo a AC) e a lactose externa está acabando. Use PDE no Sítio CAP, trave o Canal de Lactose com EIIA^Glc e religue LacI ao Operador!',
            },
          };
        }
      } else if (this.state.transcriptionRate === 'BASAL') {
        if (this.state.lactoseOpen) {
          nextExtLactose = Math.max(0, nextExtLactose - 0.6 * dtSec);
        }
        const basalCap = 32 * lactoseFactor;
        const basalRate = nextGlucose < basalCap ? 3.8 * lactoseFactor : 0;
        nextGlucose = Math.max(
          5,
          Math.min(
            95,
            nextGlucose +
              (glucoseChannelInflux + basalRate - (nextGlucose > basalCap ? 2.0 : 1.5)) * dtSec,
          ),
        );
        nextAtp =
          nextAtp < 32
            ? Math.min(32, nextAtp + 3.2 * Math.max(0.2, lactoseFactor) * dtSec)
            : Math.max(32, nextAtp - 1.5 * dtSec);
      } else {
        nextGlucose = Math.max(
          5,
          Math.min(95, nextGlucose + (glucoseChannelInflux - 2.6) * dtSec),
        );
        nextAtp = Math.max(
          12,
          Math.min(68, nextAtp + (glucoseChannelInflux * 0.55 - 1.5) * dtSec),
        );
      }

      if (nextExtLactose < 25) {
        nextExtLactose = Math.min(45, nextExtLactose + 6 * dtSec);
      }

      const nextLactoseOpen = this.state.lactoseOpen && nextExtLactose > 1;
      const nextAllolactoseAvailable = nextLactoseOpen;
      const nextLaciActiveFree =
        this.state.laciActiveFree ||
        (this.state.lactoseOpen && !nextLactoseOpen && !this.state.repressorBound);

      if (nextGlucose >= 75) {
        nextEndogenous = true;
        nextCampAvailable = false;
      } else if (!nextGlucoseOpen && nextEndogenous && nextGlucose <= 35) {
        nextEndogenous = false;
        nextCampAvailable = true;
      } else if (!nextGlucoseOpen && !nextEndogenous) {
        nextCampAvailable = true;
      }

      const nextPdeAvailable =
        this.state.capCampBound && (nextGlucoseOpen || nextEndogenous);

      const changed =
        nextGlucoseOpen !== this.state.glucoseOpen ||
        nextLactoseOpen !== this.state.lactoseOpen ||
        nextLaciActiveFree !== this.state.laciActiveFree ||
        nextPdeAvailable !== this.state.pdeAvailable ||
        Math.round(nextExtGlucose) !== Math.round(this.state.extGlucoseLevel) ||
        Math.round(nextExtLactose) !== Math.round(this.state.extLactoseLevel) ||
        Math.round(nextGlucose) !== Math.round(this.state.intracellularGlucose) ||
        Math.round(nextAtp) !== Math.round(this.state.atpReserve) ||
        nextEndogenous !== this.state.endogenousGlucoseInhibition ||
        nextCampAvailable !== this.state.campAvailable;

      this.state = {
        ...this.state,
        glucoseOpen: nextGlucoseOpen,
        lactoseOpen: nextLactoseOpen,
        allolactoseAvailable: nextAllolactoseAvailable,
        laciActiveFree: nextLaciActiveFree,
        extGlucoseLevel: nextExtGlucose,
        extLactoseLevel: nextExtLactose,
        intracellularGlucose: nextGlucose,
        atpReserve: nextAtp,
        cellHealth: Math.round(nextAtp),
        endogenousGlucoseInhibition: nextEndogenous,
        campAvailable: nextCampAvailable,
        pdeAvailable: nextPdeAvailable,
      };
      return { state: this.getState(), changed };
    }

    // phase === 'surge': fluxo de entrada proporcional aos substratos externos + balanço metabólico contínuo
    let nextExtGlucose = this.state.glucoseOpen
      ? Math.max(0, this.state.extGlucoseLevel - 9.5 * dtSec)
      : this.state.extGlucoseLevel;
    const nextGlucoseOpen = this.state.glucoseOpen && nextExtGlucose > 1;
    const glucoseChannelInflux = nextGlucoseOpen ? 12.5 * (nextExtGlucose / 100) : 0;

    const nextExtLactose = this.state.lactoseOpen
      ? Math.max(0, this.state.extLactoseLevel - 5.5 * dtSec)
      : this.state.extLactoseLevel;
    const nextLactoseOpen = this.state.lactoseOpen && nextExtLactose > 1;
    const nextAllolactoseAvailable = nextLactoseOpen;
    const nextLaciActiveFree =
      this.state.laciActiveFree ||
      (this.state.lactoseOpen && !nextLactoseOpen && !this.state.repressorBound);

    const lactoseFactor = nextLactoseOpen ? nextExtLactose / 100 : 0;
    const lactoseProduction =
      this.state.transcriptionRate === 'HIGH'
        ? 13.5 * lactoseFactor
        : this.state.transcriptionRate === 'BASAL'
          ? 3.8 * lactoseFactor
          : 0;

    const shouldDrainAtp = !this.state.repressorBound || this.state.capCampBound;
    const nextAtp = shouldDrainAtp
      ? Math.max(56, this.state.atpReserve - 2.4 * dtSec)
      : this.state.atpReserve;
    const glucoseDecay = this.state.repressorBound && !nextLactoseOpen ? 1.1 : 2.6;
    const nextGlucose = Math.max(
      8,
      Math.min(
        98,
        this.state.intracellularGlucose +
          (glucoseChannelInflux + lactoseProduction - glucoseDecay) * dtSec,
      ),
    );

    let nextEndogenous = this.state.endogenousGlucoseInhibition;
    let nextCampAvailable = this.state.campAvailable;
    if (nextGlucose >= 75 || nextGlucoseOpen) {
      nextEndogenous = true;
      nextCampAvailable = false;
    } else if (!nextGlucoseOpen && nextEndogenous && nextGlucose <= 35) {
      nextEndogenous = false;
      nextCampAvailable = true;
    }
    if (this.state.capCampBound && !nextGlucoseOpen && !nextEndogenous && nextExtGlucose < 55) {
      nextExtGlucose = Math.min(55, nextExtGlucose + 22 * dtSec);
    }
    const nextPdeAvailable =
      this.state.capCampBound && (nextGlucoseOpen || nextEndogenous);
    const nextEiiaAvailable = nextLactoseOpen && !this.state.eiiaBound;

    const changed =
      nextGlucoseOpen !== this.state.glucoseOpen ||
      nextLactoseOpen !== this.state.lactoseOpen ||
      nextLaciActiveFree !== this.state.laciActiveFree ||
      nextEndogenous !== this.state.endogenousGlucoseInhibition ||
      nextCampAvailable !== this.state.campAvailable ||
      nextPdeAvailable !== this.state.pdeAvailable ||
      nextEiiaAvailable !== this.state.eiiaAvailable ||
      Math.round(nextExtGlucose) !== Math.round(this.state.extGlucoseLevel) ||
      Math.round(nextExtLactose) !== Math.round(this.state.extLactoseLevel) ||
      Math.round(nextAtp) !== Math.round(this.state.atpReserve) ||
      Math.round(nextGlucose) !== Math.round(this.state.intracellularGlucose);

    this.state = {
      ...this.state,
      glucoseOpen: nextGlucoseOpen,
      lactoseOpen: nextLactoseOpen,
      allolactoseAvailable: nextAllolactoseAvailable,
      laciActiveFree: nextLaciActiveFree,
      extGlucoseLevel: nextExtGlucose,
      extLactoseLevel: nextExtLactose,
      intracellularGlucose: nextGlucose,
      atpReserve: nextAtp,
      cellHealth: Math.round(nextAtp),
      endogenousGlucoseInhibition: nextEndogenous,
      campAvailable: nextCampAvailable,
      pdeAvailable: nextPdeAvailable,
      eiiaAvailable: nextEiiaAvailable,
    };
    return { state: this.getState(), changed };
  }

  reset(preserveDiscovered = false): LacState {
    const preserved = preserveDiscovered ? this.state.discoveredIds : [];
    this.state = this.createInitialState(preserved);
    return this.getState();
  }

  /** Atalho de teste para iniciar direto a Etapa 2 (Desafio de Homeostase). */
  jumpToChallenge(targetMs = CHALLENGE_TARGET_MS): LacState {
    const allIds = LAC_MOLECULE_CATALOG.map((item) => item.id);
    this.state = {
      ...this.createInitialState(allIds),
      phase: 'challenge',
      cycleCompleted: true,
      challengeCompleted: false,
      challengeElapsedMs: 0,
      challengeTargetMs: Math.max(1000, targetMs),
      challengeWaveTimerMs: 0,
      lactoseOpen: false,
      glucoseOpen: false,
      allolactoseAvailable: false,
      repressorBound: true,
      laciActiveFree: false,
      capCampCrafted: false,
      capCampBound: false,
      rnapBound: false,
      rnapSigmaCrafted: false,
      transcriptionRate: 'NONE',
      endogenousGlucoseInhibition: false,
      campAvailable: true,
      pdeAvailable: false,
      eiiaAvailable: false,
      eiiaBound: false,
      extGlucoseLevel: 0,
      extLactoseLevel: 90,
      intracellularGlucose: 52,
      atpReserve: 80,
      cellHealth: 80,
      crisisMilestones: {
        repressorReleased: true,
        capCampBound: true,
        highTranscription: true,
        firstCycleCompleted: true,
        challengeCompleted: false,
      },
    };
    this.state = this.syncCrisisMilestones(this.state);
    return this.getState();
  }

  /** Atalho de teste para pular direto ao evento central do Boss / Laboratório Mutante. */
  jumpToBossReady(): LacState {
    const allIds = LAC_MOLECULE_CATALOG.map((item) => item.id);
    this.state = {
      ...this.createInitialState(allIds),
      phase: 'stabilized',
      cycleCompleted: true,
      challengeCompleted: true,
      challengeElapsedMs: this.state.challengeTargetMs,
      lactoseOpen: false,
      glucoseOpen: false,
      allolactoseAvailable: false,
      repressorBound: true,
      laciActiveFree: false,
      capCampCrafted: false,
      capCampBound: false,
      rnapBound: false,
      rnapSigmaCrafted: false,
      transcriptionRate: 'NONE',
      endogenousGlucoseInhibition: false,
      campAvailable: true,
      pdeAvailable: false,
      eiiaAvailable: false,
      eiiaBound: false,
      extGlucoseLevel: 0,
      extLactoseLevel: 0,
      intracellularGlucose: 56,
      atpReserve: 100,
      cellHealth: 100,
      crisisMilestones: {
        repressorReleased: true,
        capCampBound: true,
        highTranscription: true,
        firstCycleCompleted: true,
        challengeCompleted: true,
      },
    };
    this.state = this.syncCrisisMilestones(this.state);
    return this.getState();
  }

  private applyAutonomousStep(step: number): ActionFeedback | undefined {
    switch (step) {
      case 0:
        this.state = {
          ...this.state,
          lactoseOpen: true,
          glucoseOpen: false,
          allolactoseAvailable: true,
          repressorBound: true,
          laciActiveFree: false,
          capCampCrafted: false,
          capCampBound: false,
          rnapBound: false,
          rnapSigmaCrafted: false,
          endogenousGlucoseInhibition: false,
          campAvailable: true,
          pdeAvailable: false,
          eiiaAvailable: false,
          eiiaBound: false,
          extGlucoseLevel: 0,
          extLactoseLevel: 100,
          transcriptionRate: 'NONE',
          intracellularGlucose: 12,
          atpReserve: 25,
          cellHealth: 25,
        };
        return {
          valid: true,
          eventCode: 'LACTOSE_INFLUX',
          message: 'Ciclo automático (1/6): Lactose entra pela permease e forma Alolactose.',
        };
      case 1:
        this.state = {
          ...this.state,
          repressorBound: false,
          laciActiveFree: false,
          extLactoseLevel: 80,
          atpReserve: 30,
          cellHealth: 30,
        };
        return {
          valid: true,
          eventCode: 'ALLOSTERIC_SHIFT',
          message: 'Ciclo automático (2/6): Alolactose desliga o repressor LacI do Operador (O).',
        };
      case 2:
        this.state = {
          ...this.state,
          capCampCrafted: true,
          capCampBound: true,
          extLactoseLevel: 60,
          atpReserve: 42,
          cellHealth: 42,
        };
        return {
          valid: true,
          eventCode: 'CAP_CAMP_BOUND',
          message: 'Ciclo automático (3/6): CAP-cAMP dobra o DNA para recrutar a RNApol.',
        };
      case 3:
        this.state = {
          ...this.state,
          rnapSigmaCrafted: true,
          rnapBound: true,
          extLactoseLevel: 35,
          transcriptionRate: 'HIGH',
        };
        return {
          valid: true,
          eventCode: 'TRANSCRIPTION_HIGH',
          message: 'Ciclo automático (4/6): RNApol-σ transcreve lacZ, lacY e lacA e gera glicose.',
        };
      case 4:
        this.state = {
          ...this.state,
          endogenousGlucoseInhibition: true,
          campAvailable: false,
          pdeAvailable: true,
          eiiaAvailable: true,
          eiiaBound: false,
          extLactoseLevel: 20,
          capCampCrafted: false,
          capCampBound: false,
          transcriptionRate: 'BASAL',
          intracellularGlucose: 92,
          atpReserve: 84,
          cellHealth: 84,
        };
        return {
          valid: true,
          eventCode: 'PDE_CLEAVED',
          message:
            'Ciclo automático (5/6): Glicose inibe AC e a PDE degrada o cAMP citoplasmático, deslocando o equilíbrio e soltando CAP do DNA.',
        };
      case 5:
        this.state = {
          ...this.state,
          lactoseOpen: false,
          allolactoseAvailable: false,
          repressorBound: true,
          laciActiveFree: false,
          pdeAvailable: false,
          eiiaAvailable: false,
          eiiaBound: true,
          extLactoseLevel: 12,
          rnapBound: false,
          transcriptionRate: 'NONE',
          intracellularGlucose: 85,
          atpReserve: 100,
          cellHealth: 100,
        };
        return {
          valid: true,
          eventCode: 'HOMEOSTASIS_STABILIZED',
          message: 'Ciclo automático (6/6): Sem alolactose, LacI religa-se ao Operador e estabiliza a célula.',
        };
      default:
        return undefined;
    }
  }

  private isAdenylateCyclaseInhibited(state: LacState = this.state): boolean {
    return state.glucoseOpen || state.endogenousGlucoseInhibition;
  }

  private enterChallengePhase(): LacState {
    return this.syncCrisisMilestones({
      ...this.state,
      phase: 'challenge',
      cycleCompleted: true,
      challengeCompleted: false,
      challengeElapsedMs: 0,
      challengeTargetMs: CHALLENGE_TARGET_MS,
      challengeWaveTimerMs: 0,
      lactoseOpen: false,
      allolactoseAvailable: false,
      repressorBound: true,
      laciActiveFree: false,
      capCampBound: false,
      capCampCrafted: false,
      rnapBound: false,
      transcriptionRate: 'NONE',
      pdeAvailable: false,
      eiiaAvailable: false,
      eiiaBound: false,
      endogenousGlucoseInhibition: false,
      campAvailable: !this.state.glucoseOpen,
      extLactoseLevel: 90,
      extGlucoseLevel: 0,
      intracellularGlucose: 68,
      atpReserve: 95,
      cellHealth: 95,
    });
  }

  private syncCrisisMilestones(state: LacState): LacState {
    const prev = state.crisisMilestones;
    const next = {
      repressorReleased: prev.repressorReleased || !state.repressorBound,
      capCampBound: prev.capCampBound || state.capCampBound,
      highTranscription: prev.highTranscription || state.transcriptionRate === 'HIGH',
      firstCycleCompleted:
        prev.firstCycleCompleted ||
        state.phase === 'challenge' ||
        state.phase === 'stabilized' ||
        state.phase === 'autonomous' ||
        state.challengeCompleted,
      challengeCompleted:
        prev.challengeCompleted ||
        state.challengeCompleted ||
        state.phase === 'stabilized' ||
        state.phase === 'autonomous',
    };
    if (
      next.repressorReleased === prev.repressorReleased &&
      next.capCampBound === prev.capCampBound &&
      next.highTranscription === prev.highTranscription &&
      next.firstCycleCompleted === prev.firstCycleCompleted &&
      next.challengeCompleted === prev.challengeCompleted
    ) {
      return state;
    }
    return {
      ...state,
      crisisMilestones: next,
    };
  }

  private createInitialState(initialDiscoveredIds: readonly MoleculeId[]): LacState {
    const validCatalogIds = new Set(LAC_MOLECULE_CATALOG.map((item) => item.id));
    const discoveredIds = [...new Set(initialDiscoveredIds)].filter((id) =>
      validCatalogIds.has(id),
    );

    return {
      glucoseOpen: true,
      lactoseOpen: false,
      repressorBound: true,
      capCampBound: false,
      rnapBound: false,
      transcriptionRate: 'NONE',
      campAvailable: false,
      allolactoseAvailable: false,
      capCampCrafted: false,
      sigmaAvailable: true,
      rnapSigmaCrafted: false,
      cellHealth: 90,
      phase: 'glucose-intro',
      introTimerMs: 0,
      extGlucoseLevel: 100,
      extLactoseLevel: 0,
      intracellularGlucose: 80,
      atpReserve: 90,
      endogenousGlucoseInhibition: false,
      laciActiveFree: false,
      pdeAvailable: false,
      eiiaAvailable: false,
      eiiaBound: false,
      cycleCompleted: false,
      challengeElapsedMs: 0,
      challengeTargetMs: CHALLENGE_TARGET_MS,
      challengeWaveTimerMs: 0,
      challengeCompleted: false,
      autonomousStep: 0,
      autonomousTimerMs: 0,
      discoveredIds,
      crisisMilestones: {
        repressorReleased: false,
        capCampBound: false,
        highTranscription: false,
        firstCycleCompleted: false,
        challengeCompleted: false,
      },
    };
  }

  private computeTranscriptionAndHealth(
    repressorBound: boolean,
    capCampBound: boolean,
    rnapBound: boolean,
  ): { transcriptionRate: TranscriptionRate; atpReserve: number; cellHealth: number } {
    const currentAtp = this.state?.atpReserve ?? 15;
    if (repressorBound || !rnapBound) {
      return {
        transcriptionRate: 'NONE',
        atpReserve: currentAtp,
        cellHealth: Math.round(currentAtp),
      };
    }
    if (capCampBound) {
      const nextAtp = Math.max(currentAtp, 40);
      return {
        transcriptionRate: 'HIGH',
        atpReserve: nextAtp,
        cellHealth: Math.round(nextAtp),
      };
    }
    const nextAtp = Math.max(currentAtp, 25);
    return {
      transcriptionRate: 'BASAL',
      atpReserve: nextAtp,
      cellHealth: Math.round(nextAtp),
    };
  }
}

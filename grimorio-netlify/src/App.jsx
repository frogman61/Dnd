import React, { useState, useEffect, useMemo, createContext, useContext, Component } from 'react';
import {
  Shield, Sword, BookOpen, Sparkles, User, Scroll, Crown, Plus, Trash2,
  ChevronRight, ChevronLeft, Download, Upload, Printer,
  Heart, Award, Backpack, AlertCircle, CheckCircle2, Dices, Flame,
  Edit3, X, ArrowUpCircle, Undo2, Star, Skull, Users,
  Coffee, Sun, Moon, Eye
} from 'lucide-react';

// ============================================================================
// 1. ERROR BOUNDARY & CONSTANTES DO SISTEMA D&D 5.5 + VSS
// ============================================================================
const STORAGE_KEY = 'grimorio_dnd55_v4_master';
const MAX_MINIONS = 4;

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-stone-950 text-stone-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-stone-900 border border-red-700 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-red-400">
              <AlertCircle className="w-6 h-6" />
              <h2 className="text-lg font-bold">Erro de Execução Detectado</h2>
            </div>
            <p className="text-xs text-stone-300">
              Ocorreu uma falha ao processar a ficha salva. Clique abaixo para restaurar os dados padrão com segurança.
            </p>
            <pre className="text-[11px] bg-stone-950 p-2.5 rounded border border-stone-800 text-red-300 overflow-auto">
              {this.state.error?.message || 'Erro desconhecido'}
            </pre>
            <button
              onClick={() => { localStorage.removeItem(STORAGE_KEY); window.location.reload(); }}
              className="w-full py-2.5 px-4 bg-red-700 hover:bg-red-600 rounded-xl font-bold text-xs text-white"
            >
              Resetar Ficha Local e Recarregar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ABILITIES = [
  { key: 'FOR', label: 'Força' },
  { key: 'DES', label: 'Destreza' },
  { key: 'CON', label: 'Constituição' },
  { key: 'INT', label: 'Inteligência' },
  { key: 'SAB', label: 'Sabedoria' },
  { key: 'CAR', label: 'Carisma' }
];

const SKILLS = [
  { key: 'acrobacia', name: 'Acrobacia', attr: 'DES' },
  { key: 'arcanismo', name: 'Arcanismo', attr: 'INT' },
  { key: 'atletismo', name: 'Atletismo', attr: 'FOR' },
  { key: 'atuacao', name: 'Atuação', attr: 'CAR' },
  { key: 'enganacao', name: 'Enganação', attr: 'CAR' },
  { key: 'furtividade', name: 'Furtividade', attr: 'DES' },
  { key: 'historia', name: 'História', attr: 'INT' },
  { key: 'intimidacao', name: 'Intimidação', attr: 'CAR' },
  { key: 'intuicao', name: 'Intuição', attr: 'SAB' },
  { key: 'investigacao', name: 'Investigação', attr: 'INT' },
  { key: 'lidar_animais', name: 'Lidar com Animais', attr: 'SAB' },
  { key: 'medicina', name: 'Medicina', attr: 'SAB' },
  { key: 'natureza', name: 'Natureza', attr: 'INT' },
  { key: 'percepcao', name: 'Percepção', attr: 'SAB' },
  { key: 'persuasao', name: 'Persuasão', attr: 'CAR' },
  { key: 'prestidigitacao', name: 'Prestidigitação', attr: 'DES' },
  { key: 'religiao', name: 'Religião', attr: 'INT' },
  { key: 'sobrevivencia', name: 'Sobrevivência', attr: 'SAB' }
];

const POINT_BUY_COSTS = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
const getMod = (s) => Math.floor(((Number(s) || 10) - 10) / 2);
const fmtMod = (m) => (m >= 0 ? `+${m}` : `${m}`);
const getPB = (lvl) => 2 + Math.floor((Math.max(1, Number(lvl) || 1) - 1) / 4);
const ASI_LEVELS = { guerreiro: [4, 6, 8, 12, 14, 16, 19], ladino: [4, 8, 10, 12, 16, 19] };
const isAsiLevel = (cid, lvl) => (ASI_LEVELS[cid] || [4, 8, 12, 16, 19]).includes(lvl);
const cantripsFor = (cls, lvl) =>
  cls.cantrips ? cls.cantrips + (cls.id === 'artifice' ? [10, 14] : [4, 10]).filter(s => lvl >= s).length : 0;
// Multiclasse: Guerreiro pede FOR *ou* DES 13+; demais classes pedem todos os atributos primários 13+
const meetsPrereq = (cls, attrs) =>
  cls.id === 'guerreiro' ? cls.primaryAttr.some(a => attrs[a] >= 13) : cls.primaryAttr.every(a => attrs[a] >= 13);

const normalize = (p = {}) => {
  const d = createDefaultCharacter();
  const source = p && typeof p === 'object' && !Array.isArray(p) ? p : {};
  return {
    ...d, ...source,
    attrMethod: source.attrMethod === 'roll' ? 'manual' : source.attrMethod || 'standard',
    baseAttrs: { ...d.baseAttrs, ...(source.baseAttrs && typeof source.baseAttrs === 'object' ? source.baseAttrs : {}) },
    tempAttrAdj: { ...d.tempAttrAdj, ...(source.tempAttrAdj && typeof source.tempAttrAdj === 'object' ? source.tempAttrAdj : {}) },
    deathSaves: { successes: 0, failures: 0, ...(source.deathSaves || {}) },
    currency: { pc: 0, pp: 0, pe: 0, po: 0, pl: 0, ...(source.currency || {}) },
    levels: Array.isArray(source.levels) && source.levels.length ? source.levels : d.levels,
    items: Array.isArray(source.items) ? source.items : [],
    companions: Array.isArray(source.companions) ? source.companions : []
  };
};

const UiCtx = createContext({});

const Diamond = ({ active, onClick, title, colorClass = '' }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    className={`inline-block w-3 h-3 rotate-45 border border-current transition shrink-0 ${
      active ? (colorClass || 'bg-current') : 'bg-transparent hover:bg-current/20'
    }`}
  />
);

// Fileira de losangos (usos gastos). onChange recebe o novo total gasto.
const Pips = ({ max, used = 0, onChange, colorClass }) => (
  <div className="flex gap-1">
    {Array.from({ length: max }, (_, i) => (
      <Diamond key={i} active={i < used} colorClass={colorClass} onClick={() => onChange(i < used ? i : i + 1)} />
    ))}
  </div>
);

const Panel = ({ title, icon: Icon, right, strong, bodyClass = 'p-3 space-y-2.5 text-xs', children }) => {
  const ui = useContext(UiCtx);
  return (
    <div className={`rounded-xl overflow-hidden ${strong ? 'border-2' : 'border'} ${ui.box}`}>
      <div className={`px-3 py-1.5 text-xs font-bold uppercase border-b flex items-center justify-between gap-2 ${ui.header}`}>
        <span className="flex items-center gap-1.5">{Icon && <Icon className="w-4 h-4" />}{title}</span>
        {right}
      </div>
      <div className={bodyClass}>{children}</div>
    </div>
  );
};

const Sub = ({ className = '', children }) => (
  <div className={`p-2.5 rounded-lg bg-current/5 border border-current/15 ${className}`}>{children}</div>
);

const StatBox = ({ icon: Icon, value, label }) => {
  const ui = useContext(UiCtx);
  return (
    <div className={`p-2.5 rounded-xl border-2 ${ui.box}`}>
      <Icon className={`w-4 h-4 mx-auto mb-0.5 ${ui.accent}`} />
      <div className="text-xl font-serif font-black">{value}</div>
      <div className="text-[10px] font-bold uppercase">{label}</div>
    </div>
  );
};

const Modal = ({ title, onClose, size = 'max-w-md', children }) => {
  const ui = useContext(UiCtx);
  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className={`${size} w-full rounded-2xl border-2 p-5 space-y-3 text-xs ${ui.sheet}`}>
        <div className="flex justify-between items-center">
          <h3 className="font-serif font-bold text-lg">{title}</h3>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
};

const FULL_SLOTS = {
  1: [2], 2: [3], 3: [4, 2], 4: [4, 3], 5: [4, 3, 2], 6: [4, 3, 3], 7: [4, 3, 3, 1],
  8: [4, 3, 3, 2], 9: [4, 3, 3, 3, 1], 10: [4, 3, 3, 3, 2], 11: [4, 3, 3, 3, 2, 1],
  12: [4, 3, 3, 3, 2, 1], 13: [4, 3, 3, 3, 2, 1, 1], 14: [4, 3, 3, 3, 2, 1, 1],
  15: [4, 3, 3, 3, 2, 1, 1, 1], 16: [4, 3, 3, 3, 2, 1, 1, 1], 17: [4, 3, 3, 3, 2, 1, 1, 1, 1],
  18: [4, 3, 3, 3, 3, 1, 1, 1, 1], 19: [4, 3, 3, 3, 3, 2, 1, 1, 1], 20: [4, 3, 3, 3, 3, 2, 2, 1, 1]
};

const PREP_PROGRESSION = {
  full: { 1: 4, 2: 5, 3: 6, 4: 7, 5: 9, 6: 10, 7: 11, 8: 12, 9: 14, 10: 15, 11: 16, 12: 16, 13: 17, 14: 17, 15: 18, 16: 18, 17: 19, 18: 20, 19: 21, 20: 22 },
  wizard: { 1: 4, 2: 5, 3: 6, 4: 7, 5: 9, 6: 10, 7: 11, 8: 12, 9: 14, 10: 15, 11: 16, 12: 16, 13: 17, 14: 18, 15: 19, 16: 21, 17: 22, 18: 23, 19: 24, 20: 25 },
  sorcerer: { 1: 2, 2: 4, 3: 6, 4: 7, 5: 9, 6: 10, 7: 11, 8: 12, 9: 14, 10: 15, 11: 16, 12: 16, 13: 17, 14: 17, 15: 18, 16: 18, 17: 19, 18: 20, 19: 21, 20: 22 },
  pact: { 1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 7, 7: 8, 8: 9, 9: 10, 10: 10, 11: 11, 12: 11, 13: 12, 14: 12, 15: 13, 16: 13, 17: 14, 18: 14, 19: 15, 20: 15 },
  half: { 1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 6, 7: 7, 8: 7, 9: 9, 10: 9, 11: 10, 12: 10, 13: 11, 14: 11, 15: 12, 16: 12, 17: 14, 18: 14, 19: 15, 20: 15 },
  third: { 3: 3, 4: 4, 5: 4, 6: 4, 7: 5, 8: 6, 9: 6, 10: 7, 11: 8, 12: 8, 13: 9, 14: 10, 15: 10, 16: 11, 17: 11, 18: 11, 19: 12, 20: 13 }
};

// ============================================================================
// 2. CATÁLOGOS: TALENTOS DE ORIGEM, 30 ESPÉCIES, 24 ANTECEDENTES E 23 CLASSES
// ============================================================================
const ORIGIN_FEATS = {
  'Alerta': { name: 'Alerta', effect: 'init_pb', desc: '+BP na Iniciativa e pode trocar Iniciativa com aliado voluntário.' },
  'Vigoroso': { name: 'Vigoroso', effect: 'tough_hp', desc: '+2 PV máximos por nível de personagem (retroativo).' },
  'Sortudo': { name: 'Sortudo', effect: 'lucky_pb', desc: 'Pontos de Sorte = BP por Descanso Longo para Vantagem ou impor Desvantagem.' },
  'Iniciado em Magia (Mago)': { name: 'Iniciado em Magia (Mago)', effect: 'magic_init', desc: '2 truques e 1 magia de 1º círculo de Mago (1x/Descanso Longo sem espaço).' },
  'Iniciado em Magia (Clérigo)': { name: 'Iniciado em Magia (Clérigo)', effect: 'magic_init', desc: '2 truques e 1 magia de 1º círculo de Clérigo (1x/Descanso Longo sem espaço).' },
  'Iniciado em Magia (Druida)': { name: 'Iniciado em Magia (Druida)', effect: 'magic_init', desc: '2 truques e 1 magia de 1º círculo de Druida (1x/Descanso Longo sem espaço).' },
  'Artífice / Fabricante': { name: 'Artífice / Fabricante', effect: 'crafter', desc: 'Proficiência com 3 ferramentas de artesão e desconto de 20% em compras.' },
  'Curandeiro': { name: 'Curandeiro', effect: 'healer', desc: 'Usa Kit de Curandeiro para gastar Dado de Vida do alvo e rerrola 1s em curas.' },
  'Músico': { name: 'Músico', effect: 'musician', desc: '3 instrumentos musicais e concede Inspiração Heroica após descansos.' },
  'Atacante Selvagem': { name: 'Atacante Selvagem', effect: 'savage', desc: '1x/turno rola dados de dano da arma duas vezes e escolhe o maior.' },
  'Habilidoso': { name: 'Habilidoso', effect: 'skilled', desc: 'Proficiência em 3 perícias ou ferramentas à escolha.' },
  'Valentão de Taverna': { name: 'Valentão de Taverna', effect: 'brawler', desc: 'Ataque desarmado 1d4+FOR, empurra 1,5m e proficiência com armas improvisadas.' }
};

const SPECIES = [
  { id: 'humano', name: 'Humano', source: 'PHB 2024', speed: 9, size: 'Médio/Pequeno', traits: ['Versátil (+1 Talento de Origem)', 'Engenhoso (Inspiração Heroica após Descanso Longo)'], sublineages: [] },
  {
    id: 'aasimar', name: 'Aasimar', source: 'PHB 2024', speed: 9, size: 'Médio/Pequeno',
    traits: ['Visão no Escuro 18m', 'Resistência Celestial (Necrótico e Radiante)', 'Portador da Luz (Truque Luz)', 'Mãos Curativas (BP d4)', 'Revelação Celestial (Nv.3)'],
    sublineages: ['Asas Celestiais', 'Mortalha Necrótica', 'Resplendor Interior']
  },
  {
    id: 'draconato', name: 'Draconato', source: 'PHB 2024 / FTD', speed: 9, size: 'Médio',
    traits: ['Ancestralidade Dracônica', 'Arma de Sopro (1d10)', 'Resistência Elemental', 'Visão no Escuro 18m', 'Voo Dracônico (Nv.5)'],
    sublineages: [
      'Cromático: Vermelho (Fogo)', 'Cromático: Azul (Elétrico)', 'Cromático: Verde (Venenoso)', 'Cromático: Preto (Ácido)', 'Cromático: Branco (Frio)',
      'Metálico: Dourado (Fogo)', 'Metálico: Prateado (Frio)', 'Metálico: Bronze (Elétrico)', 'Metálico: Cobre (Ácido)', 'Metálico: Latão (Fogo)',
      'Gema: Ametista (Energia)', 'Gema: Cristal (Radiante)', 'Gema: Esmeralda (Psíquico)', 'Gema: Safira (Trovejante)', 'Gema: Topázio (Necrótico)'
    ]
  },
  { id: 'elfo', name: 'Elfo', source: 'PHB 2024', speed: 9, size: 'Médio', traits: ['Visão no Escuro 18m', 'Ancestralidade Feérica', 'Sentidos Aguçados', 'Transe (4h)'], sublineages: ['Alto Elfo', 'Elfo da Floresta (10,5m desl.)', 'Drow (Visão Escuro 36m)'] },
  { id: 'anao', name: 'Anão', source: 'PHB 2024', speed: 9, size: 'Médio', traits: ['Visão no Escuro 36m', 'Resiliência Anã (Veneno)', 'Tenacidade Anã (+1 PV/nível)', 'Sentido Sísmico'], sublineages: [] },
  { id: 'gnomo', name: 'Gnomo', source: 'PHB 2024', speed: 9, size: 'Pequeno', traits: ['Visão no Escuro 18m', 'Esperteza Gnômica (Vantagem INT/SAB/CAR vs magia)'], sublineages: ['Gnomo da Floresta', 'Gnomo das Rochas'] },
  { id: 'golias', name: 'Golias', source: 'PHB 2024', speed: 9, size: 'Médio', traits: ['Constituição Poderosa', 'Forma Grande (Nv.5)', 'Ancestralidade Gigante (BP/dia)'], sublineages: ['Gigante das Nuvens', 'Gigante do Fogo', 'Gigante do Gelo', 'Gigante da Colina', 'Gigante da Pedra', 'Gigante da Tempestade'] },
  { id: 'halfling', name: 'Halfling', source: 'PHB 2024', speed: 9, size: 'Pequeno', traits: ['Sortudo (rerrola 1 no d20)', 'Bravura', 'Agilidade Halfling', 'Furtividade Natural'], sublineages: [] },
  { id: 'orc', name: 'Orc', source: 'PHB 2024', speed: 9, size: 'Médio', traits: ['Visão no Escuro 36m', 'Ímpeto de Adrenalina', 'Resistência Implacável (1 PV 1x/dia)'], sublineages: [] },
  { id: 'tiferino', name: 'Tiferino', source: 'PHB 2024', speed: 9, size: 'Médio/Pequeno', traits: ['Visão no Escuro 18m', 'Presença Sobrenatural', 'Legado Infernal'], sublineages: ['Abissal (Veneno)', 'Ctônico (Necrótico)', 'Infernal (Fogo)'] },
  { id: 'tortle', name: 'Tortle', source: 'MotM', speed: 9, size: 'Médio', traits: ['Armadura Natural (CA fixa 17)', 'Retirar-se para o Casco (+4 CA)'], sublineages: [] },
  { id: 'aarakocra', name: 'Aarakocra', source: 'MotM', speed: 9, size: 'Médio', traits: ['Voo 15m', 'Garras 1d6', 'Arauto dos Ventos'], sublineages: [] },
  { id: 'bugbear', name: 'Bugbear', source: 'MotM', speed: 9, size: 'Médio', traits: ['Braços Longos (+1,5m alcance)', 'Ataque Surpresa (+2d6)', 'Furtivo'], sublineages: [] },
  { id: 'centauro', name: 'Centauro', source: 'MotM', speed: 12, size: 'Médio', traits: ['Feérico', 'Investida 1d6', 'Constituição Equina'], sublineages: [] },
  { id: 'changeling', name: 'Changeling (Transmorfo)', source: 'MotM', speed: 9, size: 'Médio/Pequeno', traits: ['Feérico', 'Alterar Aparência', 'Instintos Mutáveis'], sublineages: [] },
  { id: 'dhampir', name: 'Dhampir', source: 'VRGR', speed: 10.5, size: 'Médio/Pequeno', traits: ['Visão no Escuro 18m', 'Escalada Aracnídea', 'Mordida Vampírica (CON)'], sublineages: [] },
  { id: 'duergar', name: 'Duergar', source: 'MotM', speed: 9, size: 'Médio', traits: ['Visão no Escuro 36m', 'Magia Duergar (Aumentar/Invisibilidade)'], sublineages: [] },
  { id: 'eladrin', name: 'Eladrin', source: 'MotM', speed: 9, size: 'Médio', traits: ['Passo Feérico (Estações)', 'Ancestralidade Feérica'], sublineages: ['Outono', 'Inverno', 'Primavera', 'Verão'] },
  { id: 'fada', name: 'Fada (Fairy)', source: 'MotM', speed: 9, size: 'Pequeno', traits: ['Feérico', 'Voo 9m', 'Magia Feérica'], sublineages: [] },
  { id: 'firbolg', name: 'Firbolg', source: 'MotM', speed: 9, size: 'Médio', traits: ['Passo Oculto', 'Fala das Feras e Folhas'], sublineages: [] },
  { id: 'genasi', name: 'Genasi', source: 'MotM', speed: 9, size: 'Médio/Pequeno', traits: ['Legado Elemental', 'Resistência Elemental'], sublineages: ['Ar (Elétrico)', 'Terra (Ácido)', 'Fogo (Fogo)', 'Água (Frio)'] },
  { id: 'githyanki', name: 'Githyanki', source: 'MotM', speed: 9, size: 'Médio', traits: ['Conhecimento Astral', 'Psiônicos Githyanki'], sublineages: [] },
  { id: 'githzerai', name: 'Githzerai', source: 'MotM', speed: 9, size: 'Médio', traits: ['Disciplina Mental', 'Psiônicos Githzerai'], sublineages: [] },
  { id: 'goblin', name: 'Goblin', source: 'MotM', speed: 9, size: 'Pequeno', traits: ['Fúria dos Pequenos', 'Escapada Ágil'], sublineages: [] },
  { id: 'harengon', name: 'Harengon', source: 'MotM', speed: 9, size: 'Médio/Pequeno', traits: ['Gatilho de Lebre (+BP Iniciativa)', 'Salto de Coelho'], sublineages: [] },
  { id: 'kenku', name: 'Kenku', source: 'MotM', speed: 9, size: 'Médio/Pequeno', traits: ['Mimetismo', 'Lembrança Especializada'], sublineages: [] },
  { id: 'kobold', name: 'Kobold', source: 'MotM', speed: 9, size: 'Pequeno', traits: ['Grito Dracônico', 'Legado Kobold'], sublineages: [] },
  { id: 'renascido', name: 'Renascido (Reborn)', source: 'VRGR', speed: 9, size: 'Médio/Pequeno', traits: ['Natureza Imortal (Resistência Veneno, sem respirar/dormir)', 'Conhecimento de Vidas Passadas (+1d6)'], sublineages: [] },
  { id: 'tabaxi', name: 'Tabaxi', source: 'MotM', speed: 9, size: 'Médio/Pequeno', traits: ['Agilidade Felina', 'Garras de Gato'], sublineages: [] },
  { id: 'geppettin', name: 'Geppettin (Boneco Vivo)', source: 'VSS', speed: 9, size: 'Pequeno', traits: ['Natureza de Construto', 'Construção Artesanal'], sublineages: ['Porcelana', 'Marionete', 'Brinquedo de Lata'] }
];

const BACKGROUNDS = [
  { id: 'acolito', name: 'Acólito', source: 'PHB 2024', attrs: ['INT', 'SAB', 'CAR'], skills: ['intuicao', 'religiao'], feat: 'Iniciado em Magia (Clérigo)' },
  { id: 'artesao', name: 'Artesão', source: 'PHB 2024', attrs: ['FOR', 'DES', 'INT'], skills: ['investigacao', 'persuasao'], feat: 'Artífice / Fabricante' },
  { id: 'artista', name: 'Artista', source: 'PHB 2024', attrs: ['FOR', 'DES', 'CAR'], skills: ['acrobacia', 'atuacao'], feat: 'Músico' },
  { id: 'charlatao', name: 'Charlatão', source: 'PHB 2024', attrs: ['DES', 'CON', 'CAR'], skills: ['enganacao', 'prestidigitacao'], feat: 'Habilidoso' },
  { id: 'criminoso', name: 'Criminoso', source: 'PHB 2024', attrs: ['DES', 'CON', 'INT'], skills: ['furtividade', 'prestidigitacao'], feat: 'Alerta' },
  { id: 'eremita', name: 'Eremita', source: 'PHB 2024', attrs: ['CON', 'SAB', 'CAR'], skills: ['medicina', 'religiao'], feat: 'Curandeiro' },
  { id: 'escriba', name: 'Escriba', source: 'PHB 2024', attrs: ['DES', 'INT', 'SAB'], skills: ['investigacao', 'percepcao'], feat: 'Habilidoso' },
  { id: 'fazendeiro', name: 'Fazendeiro', source: 'PHB 2024', attrs: ['FOR', 'CON', 'SAB'], skills: ['lidar_animais', 'natureza'], feat: 'Vigoroso' },
  { id: 'guarda', name: 'Guarda', source: 'PHB 2024', attrs: ['FOR', 'INT', 'SAB'], skills: ['atletismo', 'percepcao'], feat: 'Alerta' },
  { id: 'guia', name: 'Guia', source: 'PHB 2024', attrs: ['DES', 'CON', 'SAB'], skills: ['furtividade', 'sobrevivencia'], feat: 'Iniciado em Magia (Druida)' },
  { id: 'marinheiro', name: 'Marinheiro', source: 'PHB 2024', attrs: ['FOR', 'DES', 'SAB'], skills: ['acrobacia', 'percepcao'], feat: 'Valentão de Taverna' },
  { id: 'mercador', name: 'Mercador', source: 'PHB 2024', attrs: ['CON', 'INT', 'CAR'], skills: ['lidar_animais', 'persuasao'], feat: 'Sortudo' },
  { id: 'nobre', name: 'Nobre', source: 'PHB 2024', attrs: ['FOR', 'INT', 'CAR'], skills: ['historia', 'persuasao'], feat: 'Habilidoso' },
  { id: 'sabio', name: 'Sábio', source: 'PHB 2024', attrs: ['CON', 'INT', 'SAB'], skills: ['arcanismo', 'historia'], feat: 'Iniciado em Magia (Mago)' },
  { id: 'soldado', name: 'Soldado', source: 'PHB 2024', attrs: ['FOR', 'DES', 'CON'], skills: ['atletismo', 'intimidacao'], feat: 'Atacante Selvagem' },
  { id: 'andarilho', name: 'Andarilho', source: 'PHB 2024', attrs: ['DES', 'SAB', 'CAR'], skills: ['furtividade', 'intuicao'], feat: 'Sortudo' },
  { id: 'heroi_povo', name: 'Herói do Povo', source: 'Clássico', attrs: ['FOR', 'CON', 'SAB'], skills: ['lidar_animais', 'sobrevivencia'], feat: 'Vigoroso' },
  { id: 'forasteiro', name: 'Forasteiro', source: 'Clássico', attrs: ['FOR', 'CON', 'SAB'], skills: ['atletismo', 'sobrevivencia'], feat: 'Atacante Selvagem' },
  { id: 'orfao', name: 'Órfão', source: 'Clássico', attrs: ['DES', 'INT', 'SAB'], skills: ['furtividade', 'prestidigitacao'], feat: 'Sortudo' },
  { id: 'cavaleiro_ordem', name: 'Cavaleiro da Ordem', source: 'Clássico', attrs: ['FOR', 'SAB', 'CAR'], skills: ['historia', 'persuasao'], feat: 'Alerta' },
  { id: 'coveiro_vss', name: 'Coveiro / Embalsamador', source: 'VSS', attrs: ['FOR', 'CON', 'INT'], skills: ['medicina', 'religiao'], feat: 'Vigoroso' },
  { id: 'cientista_vss', name: 'Cientista Louco', source: 'VSS', attrs: ['CON', 'INT', 'SAB'], skills: ['arcanismo', 'investigacao'], feat: 'Artífice / Fabricante' },
  { id: 'cultista_vss', name: 'Cultista Oculto', source: 'VSS', attrs: ['INT', 'SAB', 'CAR'], skills: ['enganacao', 'religiao'], feat: 'Iniciado em Magia (Mago)' },
  { id: 'cacador_bruxas_vss', name: 'Caçador de Bruxas', source: 'VSS', attrs: ['DES', 'INT', 'SAB'], skills: ['arcanismo', 'investigacao'], feat: 'Alerta' }
];

// ============================================================================
// 3. SUBCLASSES COMPLETAS: NECROMANTE (8), GUERREIRO (7) E PALADINO (7)
// ============================================================================
const NECROMANCER_SUBCLASSES = {
  'Soberano (Overlord)': {
    summary: 'Comandante supremo de mortos-vivos que fortalece seus servos com Charnel Aura (+1/+2/+3) e domina mentes.',
    milestones: {
      3: 'Charnel Aura (Ação Bônus: gasta 5/10/15 pts; mortos-vivos a 9m ganham +1/+2/+3 em ataques, danos e CA) + Magias de Soberano.',
      6: 'Despotic Discourse: adiciona +INT (mín. +1) em Enganação, Intimidação e Persuasão.',
      10: 'Servos Sacrificiais: Reação redireciona ataque sofrido para servo a 1,5m (1x/Descanso Curto ou espaço 2º+).',
      20: 'Tirano: aprimora Lichdom e conjura magias de dominação gastando Charnel Touch.'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Perdição (Bane)', 'Comando (Command)', 'Detectar Pensamentos', 'Imobilizar Pessoa'] },
      { level: 5, spells: ['Velocidade (Haste)', 'Lentidão (Slow)'] },
      { level: 7, spells: ['Compulsão', 'Confusão'] },
      { level: 9, spells: ['Dominar Pessoa', 'Missão (Geas)'] }
    ]
  },
  'Senhor dos Ossos (Bonewright)': {
    summary: 'Forja armaduras de marfim (CA base 13 + DES ou INT) e armas esqueléticas.',
    milestones: {
      3: 'Armadura Óssea (CA base 13 + DES ou INT sem armadura) + Espinhos Ósseos (+INT PV Temp).',
      6: 'Arsenal Esquelético: cria armas de osso mágicas (1d8/1d10 com INT) e Ataque Extra.',
      10: 'Fortaleza de Marfim: resistência a Cortante, Perfurante e Contundente não mágico.',
      20: 'Colosso de Ossos: forma Grande (+30 PV Temp e alcance +1,5m).'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Armadura de Agathys', 'Escudo Arcano'] },
      { level: 5, spells: ['Arma Mágica', 'Nublar'] },
      { level: 7, spells: ['Pele de Pedra', 'Guardião da Fé'] },
      { level: 9, spells: ['Muralha de Pedra', 'Manto do Cruzado'] }
    ]
  },
  'Médico Cadavérico (Gravewright)': {
    summary: 'Cirurgião profano que implanta enxertos anatômicos em si mesmo e soma +INT em Medicina.',
    milestones: {
      3: 'Cirurgia Profana (+INT em Medicina) + Enxertos Anatômicos (escolha 2 aprimoramentos permanentes).',
      6: 'Costurar Abominação: funde cadáveres em um Golem de Carne.',
      10: 'Reanimação de Emergência: Reação ergue aliado a 0 PV com PV = seu nível.',
      20: 'Perfeição Anatômica: até 4 enxertos simultâneos e imunidade a críticos.'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Curar Ferimentos', 'Restauração Menor'] },
      { level: 5, spells: ['Revivificar', 'Vida Falsa'] },
      { level: 7, spells: ['Proteção contra a Morte', 'Praga'] },
      { level: 9, spells: ['Restauração Maior', 'Reviver os Mortos'] }
    ]
  },
  'Ceifador Espectral (Reaper)': {
    summary: 'Empunha uma foice etérea (1d10 com INT) e colhe almas ao abater inimigos.',
    milestones: {
      3: 'Foice Espectral (1d10 necrótico com INT) + Passo Fantasmagórico.',
      6: 'Colheita de Almas: recupera BP pontos de Charnel Touch ao reduzir inimigo a 0 PV.',
      10: 'Forma Incorpórea: resistência a dano não mágico e voo pairado 9m.',
      20: 'Anjo da Morte: críticos causam +4d10 necrótico e amedrontam em área.'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Infligir Ferimentos', 'Passo Nebuloso'] },
      { level: 5, spells: ['Toque Vampírico', 'Forma Gasosa'] },
      { level: 7, spells: ['Invisibilidade Maior', 'Porta Dimensional'] },
      { level: 9, spells: ['Caminho da Morte', 'Enervação'] }
    ]
  },
  'Cavaleiro da Morte (Death Knight)': {
    summary: 'Guerreiro profano revestido em armadura pesada com Golpe Profano e Corcel da Morte.',
    milestones: {
      3: 'Treinamento Marcial (Armaduras Médias, Pesadas, Escudos e Armas Marciais) + Golpe Profano (+1d8 necrótico).',
      6: 'Ataque Extra + Convocar Corcel da Morte.',
      10: 'Aura de Pavor: inimigos a 3m têm desvantagem contra medo e necrótico.',
      20: 'Explosão de Fogo Infernal: esfera 6m causando 10d6 fogo + 10d6 necrótico.'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Destruição Colérica', 'Duelo Compelido'] },
      { level: 5, spells: ['Convocar Montaria', 'Arma Elemental'] },
      { level: 7, spells: ['Aura de Vida', 'Escudo de Sombras'] },
      { level: 9, spells: ['Onda Destrutiva', 'Destruição Banidora'] }
    ]
  },
  'Mestre Pálido (Pale Master)': {
    summary: 'Substitui seu braço por um enxerto morto-vivo (+1/+3 CA natural e +1 PV/nível no Nv.10).',
    milestones: {
      3: 'Braço Morto-Vivo (+1 CA natural permanente) + Toque Paralisante.',
      6: 'Imunidade à Morte: imunidade a veneno, doenças e condição envenenado.',
      10: 'Vigor Morto-Vivo (+1 PV máximo por nível de Necromante).',
      20: 'Mestre da Legião Pálida: +3 CA natural total e imunidade a necrótico.'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Raio Adoecente', 'Mãos Flamejantes'] },
      { level: 5, spells: ['Cegueira / Surdez', 'Falar com os Mortos'] },
      { level: 7, spells: ['Praga', 'Tentáculos Negros'] },
      { level: 9, spells: ['Contágio', 'Nuvem Mortal'] }
    ]
  },
  'Bruxo de Sangue (Blood Binder)': {
    summary: 'Manipula sangue vital, sacrificando PV próprios para recuperar Charnel Touch.',
    milestones: {
      3: 'Hemomancia: sacrifica 1d6 PV próprios para recuperar 5 pontos de Charnel Touch.',
      6: 'Marionete de Sangue: força criatura a atacar um aliado dela.',
      10: 'Fervura Sanguínea: magias de necromancia ignoram resistência necrótica.',
      20: 'Senhor Carmesim: recupera PV iguais a metade do dano necrótico.'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Perdição (Bane)', 'Infligir Ferimentos'] },
      { level: 5, spells: ['Toque Vampírico', 'Lentidão'] },
      { level: 7, spells: ['Praga', 'Dominar Besta'] },
      { level: 9, spells: ['Dominar Pessoa', 'Enervação'] }
    ]
  },
  'Faraó Eterno (Pharaoh)': {
    summary: 'Monarca imortal das areias (+INT em Intimidação/Persuasão) e Vasos Canópicos.',
    milestones: {
      3: 'Presença Real (+INT em Intimidação e Persuasão) + Maldição da Tumba.',
      6: 'Vasos Canópicos: ressuscita em 1 turno com 2 × nível PV (1x/Descanso Longo).',
      10: 'Praga de Gafanhotos: enxame protetor de 4,5m com meia cobertura.',
      20: 'Deus-Rei Imortal: imunidade a envelhecimento, exaustão e necrótico/venenoso.'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Comando', 'Santuário'] },
      { level: 5, spells: ['Rogar Maldição', 'Criar Mortos-Vivos'] },
      { level: 7, spells: ['Guardião da Fé', 'Tempestade de Areia'] },
      { level: 9, spells: ['Praga de Insetos', 'Coluna de Chamas'] }
    ]
  }
};

const SURGICAL_GRAFTS = [
  { id: 'for_atletismo', label: 'Musculatura Cadavérica (+2 Atletismo)' },
  { id: 'olhos_aguia', label: 'Olhos de Predador (+2 Percepção)' },
  { id: 'pernas_galgo', label: 'Tendões Alongados (+3m Deslocamento)' },
  { id: 'placa_dermica', label: 'Placas Subdérmicas (+1 CA)' }
];

const FIGHTER_SUBCLASSES = {
  'Mestre de Batalha': {
    summary: 'Estrategista marcial com Dados de Superioridade (d8/d10/d12) e Manobras táticas.',
    milestones: {
      3: 'Superioridade em Combate (4d8 dados, CD = 8 + BP + FOR/DES) + Manobras.',
      7: 'Conheça Seu Inimigo + 5 Dados.',
      10: 'Superioridade Aprimorada (d10).',
      15: 'Implacável + 6 Dados.',
      18: 'Superioridade Suprema (d12).'
    }
  },
  'Campeão': {
    summary: 'Crítico ampliado (19–20 / 18–20), bônus na Iniciativa/Atletismo e regeneração Sobrevivente.',
    milestones: {
      3: 'Crítico Aprimorado (19–20) + Atleta Extraordinário (+½ BP em Iniciativa e Atletismo).',
      7: 'Estilo de Luta Adicional.',
      10: 'Guerreiro Heroico (Inspiração Heroica todo turno).',
      15: 'Crítico Superior (18–20).',
      18: 'Sobrevivente (regenera 5 + CON PV/turno abaixo de 50% PV).'
    }
  },
  'Cavaleiro Místico': {
    summary: 'Conjuração arcana de Mago (1/3 conjurador baseado em Inteligência) e Vínculo com Arma.',
    milestones: {
      3: 'Conjuração (INT, lista de Mago) + Vínculo com Arma.',
      7: 'Magia de Guerra (substitui 1 ataque por truque).',
      10: 'Golpe Místico (desvantagem em TR contra suas magias).',
      15: 'Investida Arcana (teleporte 9m no Surto de Ação).',
      18: 'Magia de Guerra Aprimorada.'
    }
  },
  'Guerreiro Psiônico': {
    summary: 'Canaliza telecinese por meio de Dados de Energia Psiônica (2 × BP).',
    milestones: {
      3: 'Poder Psiônico (2 × BP dados d6; Campo Protetor, Golpe Telecinético, Movimento Telecinético).',
      7: 'Adepto Telecinético (Voo psiônico + d8).',
      10: 'Mente Protegida (resistência a dano psíquico + d10).',
      15: 'Baluarte de Força (meia cobertura a 9m).',
      18: 'Mestre Telecinético (Telecinesia + d12).'
    }
  },
  'Cavaleiro Eco (EGW)': {
    summary: 'Invoca uma duplicata sombria (CA 14+BP) para atacar e trocar de lugar.',
    milestones: {
      3: 'Manifestar Eco + Encarnar Eco (CON/Descanso Longo).',
      7: 'Avatar Eco (visão remota até 300m).',
      10: 'Mártir Sombrio (intercepta ataque contra aliado).',
      15: 'Recuperação de Potencial.',
      18: 'Legião de Um (2 ecos simultâneos).'
    }
  },
  'Cavaleiro Rúnico (TCE)': {
    summary: 'Grava runas gigantes (com bônus passivos automáticos) e ativa Poder do Gigante.',
    milestones: {
      3: 'Esculpir Runas (2 runas) + Poder do Gigante (+1d6 dano, BP/Descanso Longo).',
      7: 'Escudo Rúnico + 3ª Runa.',
      10: 'Grande Estatura (+1d8 dano) + 4ª Runa.',
      15: 'Mestre das Runas (2 usos por runa) + 5ª Runa.',
      18: 'Colosso Rúnico (Enorme +1d10 dano).'
    }
  },
  'Samurai (XGE)': {
    summary: 'Espírito Lutador (Vantagem + PV Temp) e Cortesão Elegante (+SAB em Persuasão).',
    milestones: {
      3: 'Espírito Lutador (3/Descanso Longo: Vantagem nos ataques no turno + 5 PV Temp).',
      7: 'Cortesão Elegante (+SAB em Persuasão e Salvaguarda de Sabedoria).',
      10: 'Espírito Incansável (PV Temp 10).',
      15: 'Golpe Rápido (PV Temp 15).',
      18: 'Força Antes da Morte (turno extra ao cair a 0 PV).'
    }
  }
};

const PALADIN_SUBCLASSES = {
  'Juramento da Devoção': {
    summary: 'Arma Sagrada (+CAR nas jogadas de ataque com arma) e Aura de Devoção contra encantamentos.',
    milestones: {
      3: 'Arma Sagrada (+CAR nas jogadas de ataque) + Magias de Devoção.',
      7: 'Aura de Devoção: imunidade a Enfeitiçado para você e aliados na aura.',
      15: 'Punição Protetora (Reação reduz dano em 1d10 + CAR).',
      20: 'Nimbo Sagrado (luz solar 9m, dano radiante = CAR).'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Proteção contra o Bem e Mal', 'Escudo da Fé'] },
      { level: 5, spells: ['Ajuda', 'Zona da Verdade'] },
      { level: 9, spells: ['Sinal de Esperança', 'Dissipar Magia'] },
      { level: 13, spells: ['Movimentação Livre', 'Guardião da Fé'] },
      { level: 17, spells: ['Comunhão', 'Coluna de Chamas'] }
    ]
  },
  'Juramento da Glória': {
    summary: 'Aura de Alacridade (+3m deslocamento automático) e Punição Inspiradora (2d8 + Nível PV Temp).',
    milestones: {
      3: 'Atleta Inigualável + Punição Inspiradora (2d8 + Nível PV Temp).',
      7: 'Aura de Alacridade (+3m de deslocamento automático).',
      15: 'Defesa Gloriosa (+CAR na CA como Reação + contra-ataque).',
      20: 'Lenda Viva (transforma 1 erro/turno em acerto).'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Heroísmo', 'Raio Guiador'] },
      { level: 5, spells: ['Aprimorar Habilidade', 'Arma Mágica'] },
      { level: 9, spells: ['Velocidade (Haste)', 'Proteção contra Energia'] },
      { level: 13, spells: ['Compulsão', 'Movimentação Livre'] },
      { level: 17, spells: ['Comunhão', 'Conhecimento Lendário'] }
    ]
  },
  'Juramento dos Antigos': {
    summary: 'Guardião da natureza com Aura de Proteção Mística (resistência a dano de magias).',
    milestones: {
      3: 'Ira da Natureza (vinhas espectrais) + Magias dos Antigos.',
      7: 'Aura de Proteção Mística (resistência a dano causado por magias).',
      15: 'Sentinela Imortal (cai a 1 PV em vez de 0 PV 1x/Descanso Longo).',
      20: 'Campeão Ancião (regenera 10 PV/turno e magias como Ação Bônus).'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Golpe Constritor', 'Falar com Animais'] },
      { level: 5, spells: ['Raio Lunar', 'Passo Nebuloso'] },
      { level: 9, spells: ['Ampliar Plantas', 'Proteção contra Energia'] },
      { level: 13, spells: ['Tempestade de Gelo', 'Pele de Pedra'] },
      { level: 17, spells: ['Comunhão com a Natureza', 'Caminhar em Árvores'] }
    ]
  },
  'Juramento da Vingança': {
    summary: 'Voto de Inimizade (Vantagem em todos os ataques contra o alvo jurado) e perseguição implacável.',
    milestones: {
      3: 'Voto de Inimizade (Vantagem nos ataques contra alvo a 9m por 1 min).',
      7: 'Vingador Implacável.',
      15: 'Alma da Vingança (Reação ataca o alvo jurado quando ele ataca).',
      20: 'Anjo Vingador (voo 18m e aura de medo).'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Perdição (Bane)', 'Marca do Caçador'] },
      { level: 5, spells: ['Imobilizar Pessoa', 'Passo Nebuloso'] },
      { level: 9, spells: ['Velocidade (Haste)', 'Proteção contra Energia'] },
      { level: 13, spells: ['Banimento', 'Porta Dimensional'] },
      { level: 17, spells: ['Imobilizar Monstro', 'Vidência'] }
    ]
  },
  'Juramento da Conquista (XGE)': {
    summary: 'Esmaga inimigos pelo medo com Presença Conquistadora e Aura da Conquista.',
    milestones: {
      3: 'Presença Conquistadora (amedrontar 9m) + Golpe Guiado (+10 ataque).',
      7: 'Aura da Conquista (inimigos amedrontados têm desl. 0 e sofrem dano psíquico).',
      15: 'Represália Desdenhosa (dano psíquico = CAR ao ser atingido).',
      20: 'Conquistador Invencível (resistência a todo dano + crítico 19–20).'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Armadura de Agathys', 'Comando (Command)'] },
      { level: 5, spells: ['Imobilizar Pessoa', 'Arma Espiritual'] },
      { level: 9, spells: ['Rogar Maldição', 'Medo'] },
      { level: 13, spells: ['Dominar Besta', 'Pele de Pedra'] },
      { level: 17, spells: ['Nuvem Mortal', 'Dominar Pessoa'] }
    ]
  },
  'Juramento dos Guardiões (TCE)': {
    summary: 'Aura da Sentinela (+BP automático na Iniciativa) e proteção contra extraplanares.',
    milestones: {
      3: 'Vontade do Observador + Abjurar Extraplanares.',
      7: 'Aura da Sentinela (+BP automático na Iniciativa).',
      15: 'Repreensão Vigilante (2d8 + CAR de energia ao passar em TR).',
      20: 'Baluarte Mortal (visão verdadeira 36m e banimento).'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Alarme', 'Detectar Magia'] },
      { level: 5, spells: ['Raio Lunar', 'Ver o Invisível'] },
      { level: 9, spells: ['Contramágica', 'Dificultar Detecção'] },
      { level: 13, spells: ['Aura de Pureza', 'Banimento'] },
      { level: 17, spells: ['Imobilizar Monstro', 'Vidência'] }
    ]
  },
  'Quebrador de Juramentos (DMG)': {
    summary: 'Comanda mortos-vivos e soma +CAR automático nos danos corpo a corpo via Aura de Ódio.',
    milestones: {
      3: 'Controlar Mortos-Vivos + Aspecto Terrível.',
      7: 'Aura de Ódio (+CAR automático nos danos corpo a corpo seus e de mortos-vivos).',
      15: 'Resistência Sobrenatural (resistência a Cortante/Perfurante/Contundente não mágico).',
      20: 'Senhor das Trevas (aura de sombras 4d10 psíquico).'
    },
    alwaysPrepared: [
      { level: 3, spells: ['Repreensão Infernal', 'Infligir Ferimentos'] },
      { level: 5, spells: ['Coroa da Loucura', 'Escuridão'] },
      { level: 9, spells: ['Animar Mortos', 'Rogar Maldição'] },
      { level: 13, spells: ['Praga (Blight)', 'Confusão'] },
      { level: 17, spells: ['Contágio', 'Dominar Pessoa'] }
    ]
  }
};

const BATTLEMASTER_MANEUVERS = [
  'Ataque Ameaçador', 'Ataque de Desarme', 'Ataque de Derrubar', 'Ataque de Precisão',
  'Ataque de Empurrão', 'Contra-Ataque (Riposte)', 'Golpe Comandante', 'Aparar (Parry)', 'Passo de Emboscada'
];

const RUNE_KNIGHT_RUNES = [
  { id: 'nuvem', name: 'Runa da Nuvem', passive: 'Vantagem em Enganação e Prestidigitação' },
  { id: 'fogo', name: 'Runa do Fogo', passive: 'Dobra BP com Ferramentas' },
  { id: 'geada', name: 'Runa da Geada', passive: 'Vantagem em Intimidação e Lidar com Animais' },
  { id: 'pedra', name: 'Runa da Pedra', passive: 'Vantagem em Intuição + Visão Escuro 36m' },
  { id: 'colina', name: 'Runa da Colina (Nv.7)', passive: 'Resistência a Veneno' },
  { id: 'tempestade', name: 'Runa da Tempestade (Nv.7)', passive: 'Vantagem em Arcanismo + Não é surpreso' }
];

const CLASSES = [
  { id: 'necromante_vss', name: 'Necromante (VSS)', source: 'VSS', hitDie: 6, primaryAttr: ['INT'], saveProfs: ['CON', 'INT'], casterType: 'full', cantrips: 3, armorTraining: ['Leve'], weaponTraining: 'Armas Simples', toolTraining: 'Kit de Herbalismo/Venenos', subclasses: Object.keys(NECROMANCER_SUBCLASSES), features: { 1: ['Conjuração (INT)', 'Charnel Touch (5 × Nível)'], 2: ['Thralls (Lacaios)', 'Dead Space'], 3: ['Tradição Necromântica', 'Dark Arcana'], 5: ['Animar Mortos Aprimorado'], 20: ['Lichdom'] } },
  { id: 'guerreiro', name: 'Guerreiro', source: 'PHB 2024', hitDie: 10, primaryAttr: ['FOR', 'DES'], saveProfs: ['FOR', 'CON'], casterType: 'none', cantrips: 0, armorTraining: ['Leve', 'Média', 'Pesada', 'Escudos'], weaponTraining: 'Armas Simples e Marciais', toolTraining: '—', subclasses: Object.keys(FIGHTER_SUBCLASSES), features: { 1: ['Estilo de Luta', 'Retomar o Fôlego', 'Maestria em Armas'], 2: ['Surto de Ação', 'Mente Tática'], 3: ['Subclasse de Guerreiro'], 5: ['Ataque Extra'], 20: ['Três Ataques Extras'] } },
  { id: 'paladino', name: 'Paladino', source: 'PHB 2024', hitDie: 10, primaryAttr: ['FOR', 'CAR'], saveProfs: ['SAB', 'CAR'], casterType: 'half', cantrips: 0, armorTraining: ['Leve', 'Média', 'Pesada', 'Escudos'], weaponTraining: 'Armas Simples e Marciais', toolTraining: '—', subclasses: Object.keys(PALADIN_SUBCLASSES), features: { 1: ['Cura pelas Mãos (5 × Nível)', 'Conjuração (CAR)', 'Maestria em Armas'], 2: ['Estilo de Luta', 'Destruição Divina'], 3: ['Juramento Sagrado', 'Canalizar Divindade'], 5: ['Ataque Extra', 'Corcel Fiel'], 6: ['Aura de Proteção (+CAR nos TR)'], 10: ['Aura de Coragem'], 11: ['Golpes Radiantes (+1d8)'] } },
  { id: 'barbaro', name: 'Bárbaro', source: 'PHB 2024', hitDie: 12, primaryAttr: ['FOR'], saveProfs: ['FOR', 'CON'], casterType: 'none', cantrips: 0, armorTraining: ['Leve', 'Média', 'Escudos'], weaponTraining: 'Armas Simples e Marciais', toolTraining: '—', subclasses: ['Caminho do Berserker', 'Caminho do Coração Selvagem', 'Caminho da Árvore do Mundo', 'Caminho do Fanático'], features: { 1: ['Fúria', 'Defesa sem Armadura (CA 10+DES+CON)'], 2: ['Ataque Descuidado'], 3: ['Subclasse de Bárbaro'] } },
  { id: 'bardo', name: 'Bardo', source: 'PHB 2024', hitDie: 8, primaryAttr: ['CAR'], saveProfs: ['DES', 'CAR'], casterType: 'full', cantrips: 2, armorTraining: ['Leve'], weaponTraining: 'Armas Simples', toolTraining: '3 Instrumentos Musicais', subclasses: ['Colégio da Dança', 'Colégio do Glamour', 'Colégio do Conhecimento', 'Colégio da Bravura'], features: { 1: ['Inspiração Bárdica (d6)', 'Conjuração (CAR)'], 2: ['Especialização'], 3: ['Subclasse de Bardo'] } },
  { id: 'bruxo', name: 'Bruxo', source: 'PHB 2024', hitDie: 8, primaryAttr: ['CAR'], saveProfs: ['SAB', 'CAR'], casterType: 'pact', cantrips: 2, armorTraining: ['Leve'], weaponTraining: 'Armas Simples', toolTraining: '—', subclasses: ['Patrono Arquifada', 'Patrono Celestial', 'Patrono Corruptor', 'Patrono Grande Antigo'], features: { 1: ['Invocações Místicas', 'Magia de Pacto (CAR)'], 2: ['Astúcia Mágica'], 3: ['Subclasse de Bruxo'] } },
  { id: 'clerigo', name: 'Clérigo', source: 'PHB 2024', hitDie: 8, primaryAttr: ['SAB'], saveProfs: ['SAB', 'CAR'], casterType: 'full', cantrips: 3, armorTraining: ['Leve', 'Média', 'Escudos'], weaponTraining: 'Armas Simples', toolTraining: '—', subclasses: ['Domínio da Vida', 'Domínio da Luz', 'Domínio da Enganação', 'Domínio da Guerra'], features: { 1: ['Conjuração (SAB)', 'Ordem Divina'], 2: ['Canalizar Divindade'], 3: ['Subclasse de Clérigo'] } },
  { id: 'druida', name: 'Druida', source: 'PHB 2024', hitDie: 8, primaryAttr: ['SAB'], saveProfs: ['INT', 'SAB'], casterType: 'full', cantrips: 2, armorTraining: ['Leve', 'Escudos'], weaponTraining: 'Armas Simples', toolTraining: 'Kit de Herbalismo', subclasses: ['Círculo da Terra', 'Círculo da Lua', 'Círculo do Mar', 'Círculo das Estrelas'], features: { 1: ['Conjuração (SAB)', 'Druídico'], 2: ['Forma Selvagem'], 3: ['Subclasse de Druida'] } },
  { id: 'feiticeiro', name: 'Feiticeiro', source: 'PHB 2024', hitDie: 6, primaryAttr: ['CAR'], saveProfs: ['CON', 'CAR'], casterType: 'full', cantrips: 4, armorTraining: [], weaponTraining: 'Armas Simples', toolTraining: '—', subclasses: ['Feitiçaria Aberrante', 'Feitiçaria Mecânica', 'Feitiçaria Dracônica', 'Feitiçaria Selvagem'], features: { 1: ['Conjuração (CAR)', 'Feitiçaria Inata'], 2: ['Metamagia'], 3: ['Subclasse de Feiticeiro'] } },
  { id: 'guardiao', name: 'Guardião (Ranger)', source: 'PHB 2024', hitDie: 10, primaryAttr: ['DES', 'SAB'], saveProfs: ['FOR', 'DES'], casterType: 'half', cantrips: 0, armorTraining: ['Leve', 'Média', 'Escudos'], weaponTraining: 'Armas Simples e Marciais', toolTraining: '—', subclasses: ['Mestre das Feras', 'Perseguidor Sombrio', 'Caçador', 'Andarilho Feérico'], features: { 1: ['Conjuração (SAB)', 'Inimigo Favorito'], 2: ['Explorador Hábil'], 3: ['Subclasse de Guardião'] } },
  { id: 'ladino', name: 'Ladino', source: 'PHB 2024', hitDie: 8, primaryAttr: ['DES'], saveProfs: ['DES', 'INT'], casterType: 'none', cantrips: 0, armorTraining: ['Leve'], weaponTraining: 'Armas Simples e Marciais Leves/Acuidade', toolTraining: 'Ferramentas de Ladrão', subclasses: ['Trapaceiro Arcano', 'Assassino', 'Ladrão', 'Lâmina Espiritual'], features: { 1: ['Especialização', 'Ataque Furtivo (1d6)', 'Gíria de Ladrão'], 2: ['Ação Ardilosa'], 3: ['Subclasse de Ladino'] } },
  { id: 'mago', name: 'Mago', source: 'PHB 2024', hitDie: 6, primaryAttr: ['INT'], saveProfs: ['INT', 'SAB'], casterType: 'full', cantrips: 3, armorTraining: [], weaponTraining: 'Armas Simples', toolTraining: '—', subclasses: ['Abjurador', 'Adivinho', 'Evocador', 'Ilusionista', 'Escola de Necromancia'], features: { 1: ['Conjuração (INT)', 'Recuperação Arcana', 'Adepto de Rituais'], 2: ['Erudito'], 3: ['Subclasse de Mago'] } },
  { id: 'monge', name: 'Monge', source: 'PHB 2024', hitDie: 8, primaryAttr: ['DES', 'SAB'], saveProfs: ['FOR', 'DES'], casterType: 'none', cantrips: 0, armorTraining: [], weaponTraining: 'Armas Simples e Marciais Leves', toolTraining: '1 Ferramenta ou Instrumento', subclasses: ['Guerreiro da Misericórdia', 'Guerreiro das Sombras', 'Guerreiro dos Elementos', 'Guerreiro da Mão Aberta'], features: { 1: ['Artes Marciais (1d6)', 'Defesa sem Armadura (CA 10+DES+SAB)'], 2: ['Foco do Monge'], 3: ['Subclasse de Monge'] } },
  { id: 'artifice', name: 'Artífice', source: 'Eberron/TCE', hitDie: 8, primaryAttr: ['INT'], saveProfs: ['CON', 'INT'], casterType: 'half', cantrips: 2, armorTraining: ['Leve', 'Média', 'Escudos'], weaponTraining: 'Armas Simples', toolTraining: 'Ferramentas de Ladrão e Funileiro', subclasses: ['Alquimista', 'Armeiro', 'Artilheiro', 'Ferreiro de Batalha'], features: { 1: ['Funilaria Mágica', 'Conjuração (INT)'], 2: ['Infundir Item'], 3: ['Especialista Artífice'] } },
  { id: 'alquimista_vss', name: 'Alquimista (VSS)', source: 'VSS', hitDie: 6, primaryAttr: ['INT'], saveProfs: ['DES', 'INT'], casterType: 'none', cantrips: 0, armorTraining: ['Leve'], weaponTraining: 'Armas Simples', toolTraining: 'Suprimentos de Alquimista', subclasses: ['Amorfo', 'Mestre das Bombas', 'Mutagênico', 'Boticário'], features: { 1: ['Bombas Alquímicas', 'Poções'], 3: ['Campo de Estudo'] } },
  { id: 'capitao_vss', name: 'Capitão (VSS)', source: 'VSS', hitDie: 8, primaryAttr: ['CAR'], saveProfs: ['CON', 'CAR'], casterType: 'none', cantrips: 0, armorTraining: ['Leve', 'Média', 'Escudos'], weaponTraining: 'Armas Simples e Marciais', toolTraining: '—', subclasses: ['Estandarte da Águia', 'Estandarte do Leão', 'Estandarte do Carneiro', 'Estandarte do Corvo'], features: { 1: ['Grito de Guerra', 'Coorte Leal'], 3: ['Estandarte'] } },
  { id: 'artesao_vss', name: 'Artesão (Craftsman VSS)', source: 'VSS', hitDie: 10, primaryAttr: ['FOR', 'INT'], saveProfs: ['FOR', 'INT'], casterType: 'none', cantrips: 0, armorTraining: ['Leve', 'Média', 'Pesada', 'Escudos'], weaponTraining: 'Armas Simples e Marciais', toolTraining: '3 Ferramentas de Artesão', subclasses: ['Forjador Arcano', 'Mestre de Calibre', 'Mestre Mecânico', 'Armeiro'], features: { 1: ['Forja Exótica', 'Propriedades de Obra-Prima'], 3: ['Guilda de Artesãos'] } },
  { id: 'pistoleiro_vss', name: 'Pistoleiro (Gunslinger VSS)', source: 'VSS', hitDie: 8, primaryAttr: ['DES'], saveProfs: ['DES', 'CAR'], casterType: 'none', cantrips: 0, armorTraining: ['Leve'], weaponTraining: 'Armas Simples, Marciais e Armas de Fogo', toolTraining: 'Ferramentas de Funileiro', subclasses: ['Atirador de Elite', 'Pistoleiro Arcano', 'Desperado', 'Engenheiro Balístico'], features: { 1: ['Crítico Rápido', 'Saque Veloz'], 3: ['Credo do Pistoleiro'] } },
  { id: 'investigador_vss', name: 'Investigador (VSS)', source: 'VSS', hitDie: 8, primaryAttr: ['INT'], saveProfs: ['DES', 'INT'], casterType: 'none', cantrips: 0, armorTraining: ['Leve'], weaponTraining: 'Armas Simples', toolTraining: 'Kit de Disfarce', subclasses: ['Detetive', 'Inquisidor', 'Ocultista', 'Espião'], features: { 1: ['Rushed Incantation', 'Dedução'], 3: ['Especialidade'] } },
  { id: 'martir_vss', name: 'Mártir (VSS)', source: 'VSS', hitDie: 12, primaryAttr: ['CON', 'SAB'], saveProfs: ['CON', 'SAB'], casterType: 'half', cantrips: 0, armorTraining: ['Leve', 'Média', 'Escudos'], weaponTraining: 'Armas Simples e Marciais', toolTraining: '—', subclasses: ['Fardo da Redenção', 'Fardo da Ruína', 'Fardo da Verdade'], features: { 1: ['Fardo Mortal (gasta PV para poder)', 'Tormento'], 3: ['Fardo Sagrado'] } },
  { id: 'batedor_vss', name: 'Batedor (Warden VSS)', source: 'VSS', hitDie: 10, primaryAttr: ['FOR', 'CON'], saveProfs: ['FOR', 'CON'], casterType: 'none', cantrips: 0, armorTraining: ['Leve', 'Média', 'Escudos'], weaponTraining: 'Armas Simples e Marciais', toolTraining: '—', subclasses: ['Cavaleiro Negro', 'Guardião da Natureza', 'Sentinela de Pedra'], features: { 1: ['Marca da Sentinela', 'Resiliência do Guardião'], 3: ['Chamado do Guardião'] } },
  { id: 'bruxa_vss', name: 'Bruxa (Witch VSS)', source: 'VSS', hitDie: 6, primaryAttr: ['CAR'], saveProfs: ['SAB', 'CAR'], casterType: 'full', cantrips: 3, armorTraining: [], weaponTraining: 'Armas Simples', toolTraining: 'Kit de Herbalismo', subclasses: ['Coven de Sangue', 'Coven Sombrio', 'Coven Verde', 'Coven Branco'], features: { 1: ['Maldições (Hexes)', 'Familiar'], 3: ['Coven'] } },
  { id: 'espadachim_vss', name: 'Espadachim (Warmage VSS)', source: 'VSS', hitDie: 8, primaryAttr: ['INT'], saveProfs: ['CON', 'INT'], casterType: 'none', cantrips: 4, armorTraining: ['Leve'], weaponTraining: 'Armas Simples', toolTraining: '—', subclasses: ['Casa dos Bispos', 'Casa dos Reis', 'Casa dos Cavaleiros', 'Casa das Torres'], features: { 1: ['Truques Arcanos Letais', 'Truques de Guerra'], 3: ['Casa de Guerra'] } }
];

const SPELLS_CATALOG = [
  { id: 'luz', name: 'Luz (Light)', level: 0, school: 'Evocação', time: '1 Ação', range: 'Toque', c: false, r: false, m: true, dice: 'Iluminação 6m', notes: 'Conhecido automaticamente por Aasimar; objeto emite luz brilhante por 1h.' },
  { id: 'toque_arrepiante', name: 'Toque Arrepiante (Chill Touch)', level: 0, school: 'Necromancia', time: '1 Ação', range: '36m', c: false, r: false, m: false, dice: '1d10 Necrótico', notes: 'Impede alvo de recuperar PV até o início do seu próximo turno.' },
  { id: 'badalar_finados', name: 'Badalar dos Finados (Toll the Dead)', level: 0, school: 'Necromancia', time: '1 Ação', range: '18m', c: false, r: false, m: false, dice: '1d8 / 1d12 Necrótico', notes: '1d12 se o alvo já estiver ferido (Salvaguarda SAB).' },
  { id: 'raio_de_fogo', name: 'Raio de Fogo', level: 0, school: 'Evocação', time: '1 Ação', range: '36m', c: false, r: false, m: false, dice: '1d10 Ígneo', notes: 'Arremessa lança de fogo à distância.' },
  { id: 'prestidigitacao', name: 'Prestidigitação', level: 0, school: 'Transmutação', time: '1 Ação', range: '3m', c: false, r: false, m: false, dice: 'Utilidade', notes: 'Pequenos efeitos sensoriais.' },
  { id: 'orientacao', name: 'Orientação (Guidance)', level: 0, school: 'Adivinhação', time: '1 Ação', range: 'Toque', c: true, r: false, m: false, dice: '+1d4 Perícia', notes: '+1d4 em teste de perícia.' },
  { id: 'raio_adoecente', name: 'Raio Adoecente', level: 1, school: 'Necromancia', time: '1 Ação', range: '18m', c: false, r: false, m: false, dice: '2d8 Venenoso', notes: 'Deixa alvo Envenenado até o fim do seu próximo turno.' },
  { id: 'vida_falsa', name: 'Vida Falsa (False Life)', level: 1, school: 'Necromancia', time: '1 Ação', range: 'Pessoal', c: false, r: false, m: true, dice: '2d4+4 PV Temp', notes: '+5 PV Temp por círculo acima do 1º.' },
  { id: 'escudo_arcano', name: 'Escudo Arcano', level: 1, school: 'Abjuração', time: '1 Reação', range: 'Pessoal', c: false, r: false, m: false, dice: '+5 CA', notes: '+5 na CA até o início do seu próximo turno.' },
  { id: 'misseis_magicos', name: 'Mísseis Mágicos', level: 1, school: 'Evocação', time: '1 Ação', range: '36m', c: false, r: false, m: false, dice: '3x (1d4+1) Energia', notes: 'Acerto automático; +1 dardo por círculo.' },
  { id: 'curar_ferimentos', name: 'Curar Ferimentos', level: 1, school: 'Abjuração', time: '1 Ação', range: 'Toque', c: false, r: false, m: false, dice: '2d8+Mod Cura', notes: '+2d8 por círculo acima do 1º.' },
  { id: 'bencao', name: 'Bênção', level: 1, school: 'Encantamento', time: '1 Ação', range: '9m', c: true, r: false, m: true, dice: '+1d4 Atq/TR', notes: 'Até 3 aliados somam 1d4 em ataques e salvaguardas.' },
  { id: 'passo_nebuloso', name: 'Passo Nebuloso', level: 2, school: 'Conjuração', time: '1 Ação Bônus', range: 'Pessoal', c: false, r: false, m: false, dice: 'Teleporte 9m', notes: 'Teleporte rápido até 9m.' },
  { id: 'explosao_cadaverica', name: 'Explosão Cadavérica (VSS)', level: 2, school: 'Necromancia', time: '1 Ação', range: '18m', c: false, r: false, m: false, dice: '3d8 Necrótico', notes: 'Detona cadáver ou lacaio em raio de 3m (Salvaguarda DES).' },
  { id: 'animar_mortos', name: 'Animar Mortos', level: 3, school: 'Necromancia', time: '1 Minuto', range: '3m', c: false, r: false, m: true, dice: 'Cria Lacaio', notes: 'Ergue Esqueleto ou Zumbi sob seu comando por 24h.' },
  { id: 'toque_vampirico', name: 'Toque Vampírico', level: 3, school: 'Necromancia', time: '1 Ação', range: 'Pessoal', c: true, r: false, m: false, dice: '3d6 Necrótico + Cura', notes: 'Recupera PV iguais à metade do dano necrótico.' },
  { id: 'bola_de_fogo', name: 'Bola de Fogo', level: 3, school: 'Evocação', time: '1 Ação', range: '45m', c: false, r: false, m: true, dice: '8d6 Ígneo', notes: 'Explosão de 6m de raio (Salvaguarda DES).' },
  { id: 'praga', name: 'Praga (Blight)', level: 4, school: 'Necromancia', time: '1 Ação', range: '9m', c: false, r: false, m: false, dice: '8d8 Necrótico', notes: '+1d8 por círculo acima do 4º.' },
  { id: 'danca_macabra', name: 'Dança Macabra', level: 5, school: 'Necromancia', time: '1 Ação', range: '18m', c: true, r: false, m: false, dice: 'Até 5 Servos', notes: 'Anima até 5 cadáveres com +Mod INT em ataques e danos.' },
  { id: 'criar_mortos_vivos', name: 'Criar Mortos-Vivos', level: 6, school: 'Necromancia', time: '1 Minuto', range: '3m', c: false, r: false, m: true, dice: '3 Carniçais', notes: 'Cria até 3 Carniçais (Ghouls) sob seu comando.' },
  { id: 'dedo_da_morte', name: 'Dedo da Morte', level: 7, school: 'Necromancia', time: '1 Ação', range: '18m', c: false, r: false, m: false, dice: '7d8+30 Necrótico', notes: 'Humanoide morto ergue-se como Zumbi permanente.' },
  { id: 'clone', name: 'Clone', level: 8, school: 'Necromancia', time: '1 Hora', range: 'Toque', c: false, r: false, m: true, dice: 'Contingência', notes: 'Transfere sua alma para o clone se morrer.' },
  { id: 'grito_banshee', name: 'Grito da Banshee (VSS)', level: 9, school: 'Necromancia', time: '1 Ação', range: '9m Aura', c: false, r: false, m: false, dice: '10d12 Necrótico', notes: 'Inimigos a 9m falhando em CON caem a 0 PV ou sofrem 10d12.' }
];

const FAMILIAR_PRESETS = [
  { presetName: 'Esqueleto Lacaio', type: 'Morto-Vivo Reanimado', cr: 'ND 1/4', ac: 13, maxHp: 13, speed: 9, attrs: { FOR: 10, DES: 14, CON: 15, INT: 6, SAB: 8, CAR: 5 }, attacks: [{ id: 'a1', name: 'Espada Curta', bonus: '+4', damage: '1d6+2 Perfurante' }], equipment: [] },
  { presetName: 'Zumbi Reanimado', type: 'Morto-Vivo Reanimado', cr: 'ND 1/4', ac: 8, maxHp: 22, speed: 6, attrs: { FOR: 13, DES: 6, CON: 16, INT: 3, SAB: 6, CAR: 5 }, attacks: [{ id: 'a1', name: 'Pancada Cadavérica', bonus: '+3', damage: '1d6+1 Contundente' }], equipment: [] },
  { presetName: 'Familiar Corvo / Coruja', type: 'Familiar Arcano', cr: 'ND 0', ac: 11, maxHp: 5, speed: 3, attrs: { FOR: 3, DES: 13, CON: 8, INT: 2, SAB: 12, CAR: 6 }, attacks: [{ id: 'a1', name: 'Ação Ajudar / Toque', bonus: '+3', damage: '1d4+1 Perfurante' }], equipment: [] },
  { presetName: 'Guardião Esquelético Elite', type: 'Morto-Vivo Reanimado', cr: 'ND 2', ac: 16, maxHp: 32, speed: 9, attrs: { FOR: 16, DES: 14, CON: 15, INT: 8, SAB: 10, CAR: 6 }, attacks: [{ id: 'a1', name: 'Alabarda Profana', bonus: '+5', damage: '1d10+3 + 1d4 Necrótico' }], equipment: [] }
];

// ============================================================================
// 4. ESTADO INICIAL NORMALIZADO
// ============================================================================
const createDefaultCharacter = () => ({
  name: 'Malakor Vane',
  alignment: 'Leal e Neutro',
  speciesId: 'humano',
  sublineage: '',
  versatileFeat: 'Alerta',
  backgroundId: 'sabio',
  bgBonusMode: '2_1',
  bgBonusPlus2: 'INT',
  bgBonusPlus1A: 'CON',
  attrMethod: 'standard', // 'standard' | 'pointbuy' | 'manual'
  baseAttrs: { FOR: 8, DES: 14, CON: 13, INT: 15, SAB: 12, CAR: 10 },
  tempAttrAdj: { FOR: 0, DES: 0, CON: 0, INT: 0, SAB: 0, CAR: 0 },
  classId: 'necromante_vss',
  subclass: 'Soberano (Overlord)',
  classSkills: ['arcanismo', 'intimidacao'],
  expertiseSkills: ['arcanismo'],
  levels: [
    { level: 1, classId: 'necromante_vss', hpGained: 6, choice: 'Necromante (VSS) Nível 1' },
    { level: 2, classId: 'necromante_vss', hpGained: 4, choice: 'Necromante (VSS) Nível 2' },
    { level: 3, classId: 'necromante_vss', hpGained: 4, subclass: 'Soberano (Overlord)', choice: 'Necromante (VSS) Nível 3 • Subclasse: Soberano (Overlord)' }
  ],
  currentHp: 20,
  tempHp: 0,
  heroicInspiration: true,
  deathSaves: { successes: 0, failures: 0 },
  usedSlots: {},
  usedPactSlots: 0,
  luckyUsed: 0,
  // Recursos Necromante
  charnelTouchUsed: 0,
  charnelAuraActive: false,
  charnelAuraBonus: 0,
  sacrificialThrallsUsed: false,
  surgicalGrafts: ['for_atletismo', 'placa_dermica'],
  // Recursos Guerreiro
  secondWindUsed: 0,
  actionSurgeUsed: 0,
  superiorityDiceUsed: 0,
  selectedManeuvers: ['Ataque de Precisão', 'Contra-Ataque (Riposte)', 'Golpe Comandante', 'Ataque Ameaçador'],
  psiDiceUsed: 0,
  echoActive: false,
  echoUnleashUsed: 0,
  giantMightUsed: 0,
  selectedRunes: ['nuvem', 'fogo'],
  fightingSpiritUsed: 0,
  // Recursos Aasimar & Paladino
  healingHandsUsed: false,
  celestialRevelationActive: false,
  layOnHandsUsed: 0,
  channelDivinityUsed: 0,
  sacredWeaponActive: false,
  vowOfEnmityActive: false,
  // Grimório, Equipamentos & Lacaios
  selectedCantrips: ['toque_arrepiante', 'badalar_finados', 'prestidigitacao'],
  selectedSpells: ['raio_adoecente', 'vida_falsa', 'escudo_arcano', 'explosao_cadaverica'],
  currency: { pc: 15, pp: 30, pe: 0, po: 120, pl: 2 },
  items: [
    { id: 'it1', name: 'Manto do Soberano Sombrio', slot: 'Peitoral', equipped: true, attuned: true, damage: '', extraDamage: '', modifiers: { FOR: 0, DES: 0, CON: 0, INT: 0, SAB: 0, CAR: 0, CA: 2, PV: 0, speed: 0, spellAtk: 0 }, notes: '+2 CA arcana' },
    { id: 'it2', name: 'Cajado de Ossos Antigos', slot: 'Cajado', equipped: true, attuned: true, damage: '1d6 Contundente', extraDamage: '1d4 Necrótico', modifiers: { FOR: 0, DES: 0, CON: 0, INT: 0, SAB: 0, CAR: 0, CA: 0, PV: 0, speed: 0, spellAtk: 1 }, notes: '+1 Ataque Mágico e CD' }
  ],
  companions: [
    { id: 'c1', name: 'Guarda Esquelético #1', type: 'Morto-Vivo Reanimado', cr: 'ND 1/4', ac: 13, maxHp: 13, currentHp: 13, speed: 9, inCharnelAura: true, attrs: { FOR: 10, DES: 14, CON: 15, INT: 6, SAB: 8, CAR: 5 }, attacks: [{ id: 'a1', name: 'Espada Curta', bonus: '+4', damage: '1d6+2 Perfurante' }], equipment: [] }
  ],
  languages: 'Comum, Dracônico, Abissal, Infernal',
  appearance: 'Vestes negras bordadas em prata, olhos pálidos e um cajado entalhado em osso.',
  personality: 'Frio e estrategista; comanda seus servos com precisão tática.',
  backstory: 'Estudioso das artes proibidas que despertou o domínio sobre a vida e a morte.'
});

// ============================================================================
// 5. APLICAÇÃO PRINCIPAL
// ============================================================================
function GrimorioApp() {
  const [char, setChar] = useState(() => {
    try {
      const s = localStorage.getItem(STORAGE_KEY);
      return s ? normalize(JSON.parse(s)) : createDefaultCharacter();
    } catch (e) { return createDefaultCharacter(); }
  });

  const [theme, setTheme] = useState('parchment'); // 'parchment' | 'dark'
  const [activeTab, setActiveTab] = useState('sheet'); // 'creator' | 'sheet' | 'levelup'
  const [sheetView, setSheetView] = useState('front'); // 'front' | 'back' | 'both'
  const [creatorStep, setCreatorStep] = useState(1);
  const [toast, setToast] = useState(null);

  // Estados de UI auxiliares
  const [castModal, setCastModal] = useState(null);
  const [castCircle, setCastCircle] = useState(1);
  const [itemModal, setItemModal] = useState(null);
  const [minionModal, setMinionModal] = useState(null);
  const [auraSpend, setAuraSpend] = useState(5);
  const [touchSpend, setTouchSpend] = useState(5);

  // Estados de subida de nível
  const [lvlUpClass, setLvlUpClass] = useState(char.classId);
  const [lvlUpHpMode, setLvlUpHpMode] = useState('average');
  const [lvlUpRolled, setLvlUpRolled] = useState(null);
  const [lvlUpSub, setLvlUpSub] = useState(char.subclass || '');
  const [lvlUpAsi1, setLvlUpAsi1] = useState('INT');
  const [lvlUpAsi2, setLvlUpAsi2] = useState('CON');

  const notify = (msg, type = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(char)); } catch (e) { console.error(e); }
  }, [char]);

  // ==========================================================================
  // 6. CÁLCULOS AUTOMÁTICOS DE REGRAS (ATRIBUTOS, PV, CA, SUBCLASSES, MAGIA)
  // ==========================================================================
  const computed = useMemo(() => {
    const species = SPECIES.find(s => s.id === char.speciesId) || SPECIES[0];
    const background = BACKGROUNDS.find(b => b.id === char.backgroundId) || BACKGROUNDS[0];
    const primaryClass = CLASSES.find(c => c.id === char.classId) || CLASSES[0];
    const totalLevel = (char.levels || []).length || 1;
    const pb = getPB(totalLevel);

    const necroLvl = char.levels.filter(l => l.classId === 'necromante_vss').length;
    const fighterLvl = char.levels.filter(l => l.classId === 'guerreiro').length;
    const paladinLvl = char.levels.filter(l => l.classId === 'paladino').length;
    const necroSub = [...char.levels].reverse().find(l => l.classId === 'necromante_vss' && l.subclass)?.subclass || (char.classId === 'necromante_vss' ? char.subclass : '');
    const fighterSub = [...char.levels].reverse().find(l => l.classId === 'guerreiro' && l.subclass)?.subclass || (char.classId === 'guerreiro' ? char.subclass : '');
    const paladinSub = [...char.levels].reverse().find(l => l.classId === 'paladino' && l.subclass)?.subclass || (char.classId === 'paladino' ? char.subclass : '');

    // Bônus de itens equipados
    const eqBonuses = { FOR: 0, DES: 0, CON: 0, INT: 0, SAB: 0, CAR: 0, CA: 0, PV: 0, speed: 0, spellAtk: 0 };
    let attunedCount = 0;
    (char.items || []).forEach(it => {
      if (it.attuned) attunedCount += 1;
      if (it.equipped && it.modifiers) {
        Object.keys(eqBonuses).forEach(k => { eqBonuses[k] += Number(it.modifiers[k]) || 0; });
      }
    });

    // Atributos Finais (Base + Antecedente + ASI + Equipamentos + Ajustes de Sessão)
    const attrs = { ...char.baseAttrs };
    if (char.bgBonusMode === '2_1') {
      if (background.attrs.includes(char.bgBonusPlus2)) attrs[char.bgBonusPlus2] += 2;
      if (background.attrs.includes(char.bgBonusPlus1A) && char.bgBonusPlus1A !== char.bgBonusPlus2) {
        attrs[char.bgBonusPlus1A] += 1;
      }
    } else {
      background.attrs.forEach(a => { attrs[a] += 1; });
    }
    (char.levels || []).forEach(l => {
      if (l.asiBonuses) Object.entries(l.asiBonuses).forEach(([k, v]) => { attrs[k] = (attrs[k] || 10) + v; });
    });
    // Valor máximo 20 antes de itens e ajustes temporários
    ABILITIES.forEach(({ key }) => { attrs[key] = Math.min(20, attrs[key]); });
    ABILITIES.forEach(({ key }) => {
      attrs[key] += (eqBonuses[key] || 0) + (Number(char.tempAttrAdj?.[key]) || 0);
    });

    const mods = {};
    ABILITIES.forEach(({ key }) => { mods[key] = getMod(attrs[key]); });

    // Talentos de Origem ativos
    const feats = [ORIGIN_FEATS[background.feat]].filter(Boolean);
    if (species.id === 'humano' && char.versatileFeat && ORIGIN_FEATS[char.versatileFeat]) {
      if (!feats.some(f => f.name === char.versatileFeat)) feats.push(ORIGIN_FEATS[char.versatileFeat]);
    }

    // Enxertos do Médico Cadavérico
    const grafts = (necroLvl >= 3 && necroSub === 'Médico Cadavérico (Gravewright)') ? (char.surgicalGrafts || []) : [];

    // Pontos de Vida Máximos
    let maxHp = (char.levels || []).reduce((sum, l, idx) => {
      const cls = CLASSES.find(c => c.id === l.classId) || primaryClass;
      const gain = idx === 0 ? cls.hitDie : Number(l.hpGained || Math.floor(cls.hitDie / 2) + 1);
      return sum + Math.max(1, gain + mods.CON);
    }, 0);
    if (feats.some(f => f.effect === 'tough_hp')) maxHp += 2 * totalLevel;
    if (species.id === 'anao') maxHp += totalLevel;
    if (necroLvl >= 10 && necroSub === 'Mestre Pálido (Pale Master)') maxHp += necroLvl;
    maxHp = Math.max(1, maxHp + eqBonuses.PV);

    // Classe de Armadura (CA)
    let ac = 10 + mods.DES;
    if (species.id === 'tortle') ac = 17;
    if (primaryClass.id === 'barbaro' && eqBonuses.CA === 0) ac = Math.max(ac, 10 + mods.DES + mods.CON);
    if (primaryClass.id === 'monge' && eqBonuses.CA === 0) ac = Math.max(ac, 10 + mods.DES + mods.SAB);
    if (necroLvl >= 3 && necroSub === 'Senhor dos Ossos (Bonewright)' && eqBonuses.CA === 0) {
      ac = Math.max(ac, 13 + Math.max(mods.DES, mods.INT));
    }
    if (necroLvl >= 3 && necroSub === 'Mestre Pálido (Pale Master)') {
      ac += necroLvl >= 20 ? 3 : 1;
    }
    if (grafts.includes('placa_dermica')) ac += 1;
    ac += eqBonuses.CA;

    // Iniciativa e Deslocamento
    let initiative = mods.DES;
    if (feats.some(f => f.effect === 'init_pb')) initiative += pb;
    if (species.id === 'harengon') initiative += pb;
    if (fighterLvl >= 3 && fighterSub === 'Campeão') initiative += Math.ceil(pb / 2);
    if (paladinLvl >= 7 && paladinSub === 'Juramento dos Guardiões (TCE)') initiative += pb;

    let speed = species.speed + eqBonuses.speed;
    if (species.id === 'elfo' && char.sublineage?.includes('Floresta')) speed = 10.5 + eqBonuses.speed;
    if (grafts.includes('pernas_galgo')) speed += 3;
    if (paladinLvl >= 7 && paladinSub === 'Juramento da Glória') speed += 3;

    // Resistências e Imunidades Automáticas
    const resistances = [];
    if (species.id === 'aasimar') resistances.push('Necrótico', 'Radiante');
    if (species.id === 'anao' || species.id === 'renascido') resistances.push('Veneno');
    if (species.id === 'draconato' && char.sublineage) {
      const m = char.sublineage.match(/\(([^)]+)\)/);
      if (m) resistances.push(m[1]);
    }
    if (necroLvl >= 10 && necroSub === 'Senhor dos Ossos (Bonewright)') resistances.push('Cortante/Perfurante/Contundente (Não Mágico)');
    if (necroLvl >= 10 && necroSub === 'Ceifador Espectral (Reaper)') resistances.push('Dano Não Mágico');
    if (fighterLvl >= 10 && fighterSub === 'Guerreiro Psiônico') resistances.push('Psíquico');
    if (paladinLvl >= 7 && paladinSub === 'Juramento dos Antigos') resistances.push('Dano de Magias (Aura)');
    if (paladinLvl >= 15 && paladinSub === 'Quebrador de Juramentos (DMG)') resistances.push('Cortante/Perfurante/Contundente (Não Mágico)');

    // Salvaguardas e Perícias (com Aura de Proteção do Paladino no Nv.6+)
    const saveProfs = new Set(primaryClass.saveProfs);
    if (fighterLvl >= 7 && fighterSub === 'Samurai (XGE)') saveProfs.add('SAB');
    const auraOfProtection = paladinLvl >= 6 ? Math.max(1, mods.CAR) : 0;

    const skillProfs = new Set([...(background.skills || []), ...(char.classSkills || [])]);
    const skillExp = new Set(char.expertiseSkills || []);

    const skillsCalc = {};
    SKILLS.forEach(sk => {
      const isProf = skillProfs.has(sk.key);
      const isExp = skillExp.has(sk.key);
      let bonus = mods[sk.attr] + (isExp ? pb * 2 : isProf ? pb : 0);

      if (necroLvl >= 6 && necroSub === 'Soberano (Overlord)' && ['enganacao', 'intimidacao', 'persuasao'].includes(sk.key)) {
        bonus += Math.max(1, mods.INT);
      }
      if (necroLvl >= 3 && necroSub === 'Médico Cadavérico (Gravewright)' && sk.key === 'medicina') {
        bonus += Math.max(1, mods.INT);
      }
      if (necroLvl >= 3 && necroSub === 'Faraó Eterno (Pharaoh)' && ['intimidacao', 'persuasao'].includes(sk.key)) {
        bonus += Math.max(1, mods.INT);
      }
      if (fighterLvl >= 7 && fighterSub === 'Samurai (XGE)' && sk.key === 'persuasao') {
        bonus += Math.max(1, mods.SAB);
      }
      if (fighterLvl >= 3 && fighterSub === 'Campeão' && sk.key === 'atletismo' && !isProf) {
        bonus += Math.ceil(pb / 2);
      }
      if (grafts.includes('for_atletismo') && sk.key === 'atletismo') bonus += 2;
      if (grafts.includes('olhos_aguia') && sk.key === 'percepcao') bonus += 2;

      skillsCalc[sk.key] = { isProf, isExp, bonus };
    });

    const passivePerception = 10 + skillsCalc.percepcao.bonus;

    // Espaços de Magia (Multiclasse + Cavaleiro Místico + Magia de Pacto)
    let casterLvl = 0;
    const classIds = [...new Set(char.levels.map(l => l.classId))];
    classIds.forEach(cid => {
      const cls = CLASSES.find(c => c.id === cid);
      const cLvl = char.levels.filter(l => l.classId === cid).length;
      if (!cls) return;
      if (cls.casterType === 'full') casterLvl += cLvl;
      else if (cls.casterType === 'half') casterLvl += Math.ceil(cLvl / 2);
      else if (cid === 'guerreiro' && fighterSub === 'Cavaleiro Místico' && cLvl >= 3) casterLvl += Math.ceil(cLvl / 3);
    });

    const slotsMax = {};
    (FULL_SLOTS[Math.min(20, casterLvl)] || []).forEach((cnt, idx) => { slotsMax[idx + 1] = cnt; });

    const warlockLvl = char.levels.filter(l => l.classId === 'bruxo').length;
    const pactSlots = warlockLvl === 0 ? { count: 0, circle: 0 } : {
      count: warlockLvl === 1 ? 1 : warlockLvl <= 10 ? 2 : warlockLvl <= 16 ? 3 : 4,
      circle: Math.min(5, Math.ceil(warlockLvl / 2))
    };

    const spellAttr = primaryClass.primaryAttr.find(a => ['INT', 'SAB', 'CAR'].includes(a)) || 'INT';
    const spellMod = mods[spellAttr];
    const spellDc = 8 + pb + spellMod + eqBonuses.spellAtk;
    const spellAtk = pb + spellMod + eqBonuses.spellAtk;

    const primaryLvl = char.levels.filter(l => l.classId === primaryClass.id).length || 1;
    const cantripsLimit = cantripsFor(primaryClass, primaryLvl)
      || (fighterLvl >= 3 && fighterSub === 'Cavaleiro Místico' ? (fighterLvl >= 10 ? 3 : 2) : 0);
    const P = PREP_PROGRESSION;
    let spellsLimit = 0;
    if (primaryClass.casterType === 'full') {
      const t = primaryClass.id === 'mago' ? P.wizard : primaryClass.id === 'feiticeiro' ? P.sorcerer : P.full;
      spellsLimit = t[primaryLvl] || 4;
    } else if (primaryClass.casterType === 'half') {
      spellsLimit = P.half[primaryLvl] || 2;
    } else if (primaryClass.casterType === 'pact') {
      spellsLimit = P.pact[primaryLvl] || 2;
    } else if (fighterLvl >= 3 && fighterSub === 'Cavaleiro Místico') {
      spellsLimit = P.third[fighterLvl] || 3;
    }

    const armorSet = new Set(primaryClass.armorTraining || []);
    if (necroLvl >= 3 && necroSub === 'Cavaleiro da Morte (Death Knight)') {
      ['Média', 'Pesada', 'Escudos'].forEach(x => armorSet.add(x));
    }

    return {
      species, background, primaryClass, totalLevel, pb, attrs, mods, feats,
      maxHp, ac, initiative, speed, resistances, saveProfs, auraOfProtection, skillsCalc, passivePerception,
      slotsMax, pactSlots, spellAttr, spellMod, spellDc, spellAtk, cantripsLimit, spellsLimit,
      necroLvl, necroSub, fighterLvl, fighterSub, paladinLvl, paladinSub, attunedCount, armorSet
    };
  }, [char]);

  // ==========================================================================
  // 7. HANDLERS DE INTERAÇÃO
  // ==========================================================================
  const handleLongRest = () => {
    setChar(prev => ({
      ...prev,
      currentHp: computed.maxHp,
      tempHp: 0,
      heroicInspiration: prev.speciesId === 'humano' ? true : prev.heroicInspiration,
      deathSaves: { successes: 0, failures: 0 },
      usedSlots: {},
      usedPactSlots: 0,
      luckyUsed: 0,
      charnelTouchUsed: 0,
      charnelAuraActive: false,
      charnelAuraBonus: 0,
      sacrificialThrallsUsed: false,
      secondWindUsed: 0,
      actionSurgeUsed: 0,
      superiorityDiceUsed: 0,
      psiDiceUsed: 0,
      echoUnleashUsed: 0,
      giantMightUsed: 0,
      fightingSpiritUsed: 0,
      healingHandsUsed: false,
      celestialRevelationActive: false,
      layOnHandsUsed: 0,
      channelDivinityUsed: 0,
      sacredWeaponActive: false,
      vowOfEnmityActive: false
    }));
    notify('Descanso Longo concluído! PV, Espaços de Magia e Recursos restaurados.');
  };

  const handleShortRest = () => {
    setChar(prev => ({
      ...prev,
      usedPactSlots: 0,
      sacrificialThrallsUsed: false,
      secondWindUsed: Math.max(0, (prev.secondWindUsed || 0) - 1),
      actionSurgeUsed: 0,
      superiorityDiceUsed: 0,
      psiDiceUsed: Math.max(0, (prev.psiDiceUsed || 0) - 1),
      channelDivinityUsed: Math.max(0, (prev.channelDivinityUsed || 0) - 1)
    }));
    notify('Descanso Curto concluído! Surto de Ação, Dados de Superioridade, Canalizar Divindade e Pacto restaurados.');
  };

  const selectLvlUpClass = (id) => {
    const c = CLASSES.find(x => x.id === id);
    setLvlUpClass(id);
    setLvlUpSub(c?.subclasses[0] || '');
    setLvlUpRolled(null);
  };

  const handleConfirmLevelUp = () => {
    if (computed.totalLevel >= 20) return notify('Nível máximo (20) atingido!', 'error');
    const targetCls = CLASSES.find(c => c.id === lvlUpClass) || computed.primaryClass;
    const nextClassLvl = char.levels.filter(l => l.classId === targetCls.id).length + 1;

    if (nextClassLvl === 1) {
      const miss = [targetCls, computed.primaryClass].find(c => !meetsPrereq(c, computed.attrs));
      if (miss) {
        const need = miss.id === 'guerreiro' ? miss.primaryAttr.join(' ou ') : miss.primaryAttr.join(' e ');
        return notify(`Pré-requisito de Multiclasse (${miss.name}): ${need} 13+ necessário!`, 'error');
      }
    }

    const avgGain = Math.floor(targetCls.hitDie / 2) + 1;
    const hpGain = lvlUpHpMode === 'roll' && lvlUpRolled ? lvlUpRolled : avgGain;
    const isAsi = isAsiLevel(targetCls.id, nextClassLvl);
    const asiBonuses = {};
    let desc = `${targetCls.name} Nível ${nextClassLvl}`;
    if (nextClassLvl === 3 && lvlUpSub) desc += ` • Subclasse: ${lvlUpSub}`;
    if (isAsi) {
      [lvlUpAsi1, lvlUpAsi2].forEach(k => { asiBonuses[k] = (asiBonuses[k] || 0) + 1; });
      desc += ` • ASI (+1 ${lvlUpAsi1}, +1 ${lvlUpAsi2})`;
    }

    setChar(prev => ({
      ...prev,
      subclass: (nextClassLvl === 3 && targetCls.id === prev.classId) ? lvlUpSub : prev.subclass,
      levels: [...prev.levels, {
        level: computed.totalLevel + 1,
        classId: targetCls.id,
        hpGained: hpGain,
        subclass: nextClassLvl === 3 ? lvlUpSub : undefined,
        asiBonuses: isAsi ? asiBonuses : undefined,
        choice: desc
      }],
      currentHp: prev.currentHp + Math.max(1, hpGain + computed.mods.CON)
    }));
    setLvlUpRolled(null);
    setLvlUpHpMode('average');
    setActiveTab('sheet');
    notify(`Evoluiu para o Nível ${computed.totalLevel + 1}!`);
  };

  const handleUndoLevel = () => {
    if (char.levels.length <= 1) return notify('Não é possível desfazer o nível 1.', 'error');
    setChar(prev => ({ ...prev, levels: prev.levels.slice(0, -1) }));
    notify('Último nível desfeito.');
  };

  // Mantém PV atual dentro do máximo (ex.: após desfazer nível ou trocar itens)
  useEffect(() => {
    if (char.currentHp > computed.maxHp) setChar(p => ({ ...p, currentHp: computed.maxHp }));
  }, [computed.maxHp]); // eslint-disable-line

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(char, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(char.name || 'personagem').replace(/\s+/g, '_')}_dnd55.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Backup JSON exportado!');
  };

  const importJson = (e) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result ?? ''));
        const validAttrs = parsed?.baseAttrs && ABILITIES.every(({ key }) =>
          Number.isFinite(Number(parsed.baseAttrs[key]))
        );
        const validLevels = Array.isArray(parsed?.levels) &&
          parsed.levels.every(level => level && typeof level.classId === 'string' &&
            CLASSES.some(cls => cls.id === level.classId));

        if (!validAttrs || !validLevels || !parsed?.speciesId || !parsed?.classId) {
          throw new Error('Estrutura de ficha não reconhecida.');
        }

        setChar(normalize(parsed));
        notify('Ficha importada com sucesso!');
      } catch (error) {
        console.error('Falha ao importar ficha:', error);
        notify('Não foi possível importar. Verifique se o arquivo é um backup válido do Grimório.', 'error');
      } finally {
        input.value = '';
      }
    };
    reader.onerror = () => {
      notify('Não foi possível ler o arquivo selecionado.', 'error');
      input.value = '';
    };
    reader.readAsText(file);
  };

  // ==========================================================================
  // 8. ESTILOS DO TEMA (PERGAMINHO OFICIAL PHB 2024 VS MODO SOMBRIO)
  // ==========================================================================
  const isParchment = theme === 'parchment';
  const ui = {
    page: isParchment ? 'bg-[#ebe1ce] text-[#1f1914]' : 'bg-[#121115] text-[#e7e2d8]',
    sheet: isParchment ? 'bg-[#fbf6ec] border-[#5e3d26] shadow-2xl' : 'bg-[#1a181e] border-[#4b3c58] shadow-2xl',
    box: isParchment ? 'bg-[#f4ebd9] border-[#8b6a4e]' : 'bg-[#221f28] border-[#3d3347]',
    header: isParchment ? 'bg-[#e4d3b6] text-[#5c1916] border-[#8b6a4e]' : 'bg-[#2c2536] text-[#d8b4fe] border-[#4b3c58]',
    accent: isParchment ? 'text-[#7a1c1c]' : 'text-[#c084fc]',
    muted: isParchment ? 'text-[#5e5043]' : 'text-[#9e94aa]',
    input: isParchment ? 'bg-[#fffdf8] border-[#a58665] text-[#1f1914]' : 'bg-[#141218] border-[#4b3c58] text-[#f3efe6]',
    btnPrimary: isParchment ? 'bg-[#7a1c1c] hover:bg-[#5e1414] text-[#fbf6ec]' : 'bg-[#7e22ce] hover:bg-[#6b21a8] text-white',
    btnSecondary: isParchment ? 'bg-[#e3d2b5] hover:bg-[#d5c09c] text-[#291f16] border border-[#8b6a4e]' : 'bg-[#2a2433] hover:bg-[#352e40] text-[#e7e2d8] border border-[#4b3c58]',
    gridBg: isParchment
      ? { backgroundImage: 'linear-gradient(to right, rgba(139,106,78,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(139,106,78,0.12) 1px, transparent 1px)', backgroundSize: '16px 16px' }
      : {}
  };

  const renderCreator = () => {
    const pointBuySpent = Object.values(char.baseAttrs).reduce((s, v) => s + (POINT_BUY_COSTS[v] ?? 0), 0);
    const pointBuyRem = 27 - pointBuySpent;
    const canRaise = v => v < 15 && POINT_BUY_COSTS[v + 1] - POINT_BUY_COSTS[v] <= pointBuyRem;

    return (
      <div className={`max-w-5xl mx-auto rounded-2xl border-2 p-5 space-y-5 ${ui.sheet}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-current/15 pb-4">
          <div>
            <h2 className={`text-xl font-serif font-black ${ui.accent}`}>Criador de Personagem D&D 5.5 + VSS</h2>
            <p className={`text-xs ${ui.muted}`}>Etapa {creatorStep} de 5 — Siga os passos para montar sua ficha completa</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 4, 5].map(st => (
              <button
                key={st}
                onClick={() => setCreatorStep(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${creatorStep === st ? ui.btnPrimary : ui.btnSecondary}`}
              >
                {st}. {['Espécie', 'Antecedente', 'Atributos', 'Classe', 'Grimório'][st - 1]}
              </button>
            ))}
          </div>
        </div>

        {/* ETAPA 1: ESPÉCIE */}
        {creatorStep === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase mb-1">Nome do Personagem</label>
                <input type="text" value={char.name} onChange={e => setChar({ ...char, name: e.target.value })} className={`w-full px-3 py-2 rounded-lg border text-sm font-bold ${ui.input}`} />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase mb-1">Alinhamento</label>
                <select value={char.alignment} onChange={e => setChar({ ...char, alignment: e.target.value })} className={`w-full px-3 py-2 rounded-lg border text-sm ${ui.input}`}>
                  {['Leal e Bom', 'Neutro e Bom', 'Caótico e Bom', 'Leal e Neutro', 'Neutro', 'Caótico e Neutro', 'Leal e Mau', 'Neutro e Mau', 'Caótico e Mau'].map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 max-h-[28rem] overflow-y-auto pr-1">
              {SPECIES.map(sp => {
                const sel = sp.id === char.speciesId;
                return (
                  <div
                    key={sp.id}
                    onClick={() => setChar({ ...char, speciesId: sp.id, sublineage: sp.sublineages[0] || '' })}
                    className={`cursor-pointer p-3.5 rounded-xl border-2 transition ${sel ? 'border-amber-600 bg-amber-500/10' : ui.box}`}
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-bold text-sm">{sp.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-current/10 font-bold">{sp.source}</span>
                    </div>
                    <div className={`text-[11px] mb-1.5 ${ui.muted}`}>{sp.size} • Deslocamento {sp.speed}m</div>
                    <ul className="text-xs space-y-0.5">
                      {sp.traits.map((t, i) => <li key={i}>• {t}</li>)}
                    </ul>
                    {sel && sp.sublineages.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-current/15" onClick={e => e.stopPropagation()}>
                        <label className="block text-[11px] font-bold mb-1">Linhagem / Ancestralidade:</label>
                        <select value={char.sublineage} onChange={e => setChar({ ...char, sublineage: e.target.value })} className={`w-full px-2 py-1 rounded border text-xs ${ui.input}`}>
                          {sp.sublineages.map(sub => <option key={sub} value={sub}>{sub}</option>)}
                        </select>
                      </div>
                    )}
                    {sel && sp.id === 'humano' && (
                      <div className="mt-2 pt-2 border-t border-current/15" onClick={e => e.stopPropagation()}>
                        <label className="block text-[11px] font-bold mb-1">Talento de Origem Extra (Versátil):</label>
                        <select value={char.versatileFeat} onChange={e => setChar({ ...char, versatileFeat: e.target.value })} className={`w-full px-2 py-1 rounded border text-xs ${ui.input}`}>
                          {Object.keys(ORIGIN_FEATS).map(f => <option key={f} value={f}>{f}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ETAPA 2: ANTECEDENTE */}
        {creatorStep === 2 && (
          <div className="space-y-4">
            <div className={`p-4 rounded-xl border ${ui.box} flex flex-wrap items-center justify-between gap-4`}>
              <div>
                <div className="text-xs font-bold uppercase">Bônus de Atributos do Antecedente ({computed.background.attrs.join(', ')})</div>
                <div className="flex gap-2 mt-1.5">
                  <button onClick={() => setChar({ ...char, bgBonusMode: '2_1' })} className={`px-3 py-1 rounded text-xs font-bold ${char.bgBonusMode === '2_1' ? ui.btnPrimary : ui.btnSecondary}`}>+2 e +1</button>
                  <button onClick={() => setChar({ ...char, bgBonusMode: '1_1_1' })} className={`px-3 py-1 rounded text-xs font-bold ${char.bgBonusMode === '1_1_1' ? ui.btnPrimary : ui.btnSecondary}`}>+1 nos três</button>
                </div>
              </div>
              {char.bgBonusMode === '2_1' && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-bold">+2:</span>
                  <select value={char.bgBonusPlus2} onChange={e => setChar({ ...char, bgBonusPlus2: e.target.value })} className={`px-2 py-1 rounded border ${ui.input}`}>
                    {computed.background.attrs.map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                  <span className="font-bold">+1:</span>
                  <select value={char.bgBonusPlus1A} onChange={e => setChar({ ...char, bgBonusPlus1A: e.target.value })} className={`px-2 py-1 rounded border ${ui.input}`}>
                    {computed.background.attrs.filter(a => a !== char.bgBonusPlus2).map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 max-h-[26rem] overflow-y-auto pr-1">
              {BACKGROUNDS.map(bg => {
                const sel = bg.id === char.backgroundId;
                return (
                  <div
                    key={bg.id}
                    onClick={() => setChar({ ...char, backgroundId: bg.id, bgBonusPlus2: bg.attrs[0], bgBonusPlus1A: bg.attrs[1] })}
                    className={`cursor-pointer p-3.5 rounded-xl border-2 transition ${sel ? 'border-amber-600 bg-amber-500/10' : ui.box}`}
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-bold text-sm">{bg.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-current/10 font-bold">{bg.source}</span>
                    </div>
                    <div className="text-xs"><strong>Atributos:</strong> {bg.attrs.join(', ')}</div>
                    <div className="text-xs"><strong>Perícias:</strong> {bg.skills.map(s => SKILLS.find(x => x.key === s)?.name).join(', ')}</div>
                    <div className={`text-xs font-bold mt-1 ${ui.accent}`}>Talento: {bg.feat}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ETAPA 3: ATRIBUTOS (COM DEFINIR MANUALMENTE PARA ROLAGEM NA MESA) */}
        {creatorStep === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setChar({ ...char, attrMethod: 'standard', baseAttrs: { FOR: 8, DES: 14, CON: 13, INT: 15, SAB: 12, CAR: 10 } })}
                className={`px-3 py-2 rounded-lg text-xs font-bold ${char.attrMethod === 'standard' ? ui.btnPrimary : ui.btnSecondary}`}
              >
                Conjunto Padrão (15, 14, 13, 12, 10, 8)
              </button>
              <button
                onClick={() => setChar({ ...char, attrMethod: 'pointbuy', baseAttrs: { FOR: 8, DES: 14, CON: 14, INT: 15, SAB: 10, CAR: 8 } })}
                className={`px-3 py-2 rounded-lg text-xs font-bold ${char.attrMethod === 'pointbuy' ? ui.btnPrimary : ui.btnSecondary}`}
              >
                Compra de 27 Pontos ({pointBuyRem} restantes)
              </button>
              <button
                onClick={() => setChar({ ...char, attrMethod: 'manual' })}
                className={`px-3 py-2 rounded-lg text-xs font-bold ${char.attrMethod === 'manual' ? ui.btnPrimary : ui.btnSecondary}`}
              >
                Definir Manualmente (Rolagem na Mesa)
              </button>
            </div>

            {char.attrMethod === 'manual' && (
              <div className={`p-3 rounded-xl border text-xs ${ui.box}`}>
                <strong>Modo Rolagem na Mesa:</strong> Digite diretamente (3 a 20) ou use os botões <strong>- / +</strong> para inserir os valores que você rolou nos dados físicos. Os bônus do Antecedente são somados automaticamente abaixo!
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {ABILITIES.map(({ key, label }) => {
                const baseVal = char.baseAttrs[key] || 10;
                const finalVal = computed.attrs[key];
                const bonus = finalVal - baseVal;
                return (
                  <div key={key} className={`p-3.5 rounded-xl border-2 text-center ${ui.box}`}>
                    <div className="text-xs font-bold uppercase">{label}</div>
                    <div className={`text-2xl font-serif font-black my-1 ${ui.accent}`}>
                      {finalVal} <span className="text-sm">({fmtMod(computed.mods[key])})</span>
                    </div>

                    {char.attrMethod === 'standard' && (
                      <select
                        value={baseVal}
                        onChange={e => {
                          const nv = Number(e.target.value);
                          const other = Object.keys(char.baseAttrs).find(k => k !== key && char.baseAttrs[k] === nv);
                          setChar({ ...char, baseAttrs: { ...char.baseAttrs, [key]: nv, ...(other ? { [other]: baseVal } : {}) } });
                        }}
                        className={`w-full px-2 py-1 rounded border text-xs font-bold text-center ${ui.input}`}
                      >
                        {STANDARD_ARRAY.map(v => <option key={v} value={v}>Base: {v}</option>)}
                      </select>
                    )}

                    {char.attrMethod === 'pointbuy' && (
                      <div className="flex items-center justify-center gap-1.5">
                        <button onClick={() => setChar({ ...char, baseAttrs: { ...char.baseAttrs, [key]: Math.max(8, baseVal - 1) } })} className={`w-7 h-7 rounded font-bold ${ui.btnSecondary}`}>-</button>
                        <span className="text-xs font-bold w-10">{baseVal}</span>
                        <button disabled={!canRaise(baseVal)} onClick={() => setChar({ ...char, baseAttrs: { ...char.baseAttrs, [key]: baseVal + 1 } })} className={`w-7 h-7 rounded font-bold disabled:opacity-40 ${ui.btnSecondary}`}>+</button>
                      </div>
                    )}

                    {char.attrMethod === 'manual' && (
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => setChar({ ...char, baseAttrs: { ...char.baseAttrs, [key]: Math.max(3, baseVal - 1) } })} className={`w-7 h-7 rounded font-bold ${ui.btnSecondary}`}>-</button>
                        <input
                          type="number"
                          min={3}
                          max={20}
                          value={baseVal}
                          onChange={e => setChar({ ...char, baseAttrs: { ...char.baseAttrs, [key]: Math.min(20, Math.max(3, Number(e.target.value) || 3)) } })}
                          className={`w-12 py-1 text-center rounded border text-xs font-bold ${ui.input}`}
                        />
                        <button onClick={() => setChar({ ...char, baseAttrs: { ...char.baseAttrs, [key]: Math.min(20, baseVal + 1) } })} className={`w-7 h-7 rounded font-bold ${ui.btnSecondary}`}>+</button>
                      </div>
                    )}

                    <div className={`text-[11px] mt-1.5 ${ui.muted}`}>
                      Base {baseVal} {bonus !== 0 ? `${bonus > 0 ? '+' : ''}${bonus} Bônus` : ''}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ETAPA 4: CLASSE & SUBCLASSE */}
        {creatorStep === 4 && (
          <div className="space-y-4">
            <div className={`p-4 rounded-xl border ${ui.box} space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase">Subclasse / Tradição de {computed.primaryClass.name}</span>
                  <p className={`text-xs ${ui.muted}`}>As subclasses de Necromante (VSS), Guerreiro e Paladino possuem automações completas na ficha.</p>
                </div>
                <select
                  value={char.subclass}
                  onChange={e => {
                    const sub = e.target.value;
                    setChar(prev => ({
                      ...prev,
                      subclass: sub,
                      levels: prev.levels.map((l, idx) => idx === 2 ? { ...l, subclass: sub } : l)
                    }));
                  }}
                  className={`px-3 py-2 rounded-lg border text-xs font-bold ${ui.input}`}
                >
                  {computed.primaryClass.subclasses.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              {(NECROMANCER_SUBCLASSES[char.subclass] || FIGHTER_SUBCLASSES[char.subclass] || PALADIN_SUBCLASSES[char.subclass]) && (
                <div className="p-3 rounded-lg bg-current/5 border border-current/15 text-xs">
                  <strong>{char.subclass}:</strong> {(NECROMANCER_SUBCLASSES[char.subclass] || FIGHTER_SUBCLASSES[char.subclass] || PALADIN_SUBCLASSES[char.subclass]).summary}
                </div>
              )}

              <div>
                <div className="text-xs font-bold uppercase mb-1.5">Perícias de Classe (Escolha {char.classId === 'ladino' ? 4 : ['bardo', 'guardiao'].includes(char.classId) ? 3 : 2})</div>
                <div className="flex flex-wrap gap-1.5">
                  {SKILLS.map(sk => {
                    const fromBg = computed.background.skills.includes(sk.key);
                    const chosen = char.classSkills.includes(sk.key);
                    const max = char.classId === 'ladino' ? 4 : ['bardo', 'guardiao'].includes(char.classId) ? 3 : 2;
                    return (
                      <button
                        key={sk.key}
                        disabled={fromBg}
                        onClick={() => {
                          if (chosen) setChar({ ...char, classSkills: char.classSkills.filter(x => x !== sk.key) });
                          else if (char.classSkills.length < max) setChar({ ...char, classSkills: [...char.classSkills, sk.key] });
                        }}
                        className={`px-2.5 py-1 rounded text-xs font-bold ${fromBg ? 'opacity-50 border border-current' : chosen ? ui.btnPrimary : ui.btnSecondary}`}
                      >
                        {sk.name} ({sk.attr})
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 max-h-[24rem] overflow-y-auto pr-1">
              {CLASSES.map(cls => {
                const sel = cls.id === char.classId;
                return (
                  <div
                    key={cls.id}
                    onClick={() => setChar({
                      ...char,
                      classId: cls.id,
                      subclass: cls.subclasses[0] || '',
                      levels: [{ level: 1, classId: cls.id, hpGained: cls.hitDie, choice: `${cls.name} Nível 1` }],
                      selectedCantrips: [],
                      selectedSpells: [],
                      currentHp: cls.hitDie + computed.mods.CON
                    })}
                    className={`cursor-pointer p-3.5 rounded-xl border-2 transition ${sel ? 'border-amber-600 bg-amber-500/10' : ui.box}`}
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-bold text-sm">{cls.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-current/10 font-bold">{cls.source}</span>
                    </div>
                    <div className={`text-xs ${ui.muted}`}>Dado: d{cls.hitDie} • Primário: {cls.primaryAttr.join('/')}</div>
                    <div className="text-xs mt-1"><strong>Nível 1:</strong> {(cls.features[1] || []).join(', ')}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ETAPA 5: GRIMÓRIO INICIAL */}
        {creatorStep === 5 && (
          <div className="space-y-4">
            <div className={`p-3 rounded-xl border text-xs flex justify-between items-center ${ui.box}`}>
              <span>Selecione seus Truques e Magias iniciais (Truques: <strong>{char.selectedCantrips.length}/{computed.cantripsLimit}</strong> • Magias: <strong>{char.selectedSpells.length}/{computed.spellsLimit}</strong>)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 max-h-96 overflow-y-auto">
              {SPELLS_CATALOG.filter(sp => sp.level <= 2).map(sp => {
                const isSel = sp.level === 0 ? char.selectedCantrips.includes(sp.id) : char.selectedSpells.includes(sp.id);
                return (
                  <div
                    key={sp.id}
                    onClick={() => {
                      if (sp.level === 0) {
                        if (isSel) setChar({ ...char, selectedCantrips: char.selectedCantrips.filter(x => x !== sp.id) });
                        else if (char.selectedCantrips.length < computed.cantripsLimit) setChar({ ...char, selectedCantrips: [...char.selectedCantrips, sp.id] });
                        else notify(`Limite de ${computed.cantripsLimit} truques atingido!`, 'error');
                      } else {
                        if (isSel) setChar({ ...char, selectedSpells: char.selectedSpells.filter(x => x !== sp.id) });
                        else if (char.selectedSpells.length < computed.spellsLimit) setChar({ ...char, selectedSpells: [...char.selectedSpells, sp.id] });
                        else notify(`Limite de ${computed.spellsLimit} magias atingido!`, 'error');
                      }
                    }}
                    className={`cursor-pointer p-3 rounded-xl border-2 transition ${isSel ? 'border-amber-600 bg-amber-500/10' : ui.box}`}
                  >
                    <div className="flex justify-between items-center font-bold text-xs mb-1">
                      <span>{sp.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-current/10">{sp.level === 0 ? 'Truque' : `${sp.level}º`}</span>
                    </div>
                    <div className={`text-[11px] ${ui.muted}`}>{sp.school} • {sp.dice}</div>
                    <p className="text-xs mt-1">{sp.notes}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-between pt-4 border-t border-current/15">
          <button onClick={() => creatorStep > 1 ? setCreatorStep(creatorStep - 1) : setActiveTab('sheet')} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${ui.btnSecondary}`}>
            <ChevronLeft className="w-4 h-4" /> {creatorStep === 1 ? 'Voltar à Ficha' : 'Anterior'}
          </button>
          {creatorStep < 5 ? (
            <button onClick={() => setCreatorStep(creatorStep + 1)} className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${ui.btnPrimary}`}>
              Próximo <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button onClick={() => { setChar({ ...char, currentHp: computed.maxHp }); setActiveTab('sheet'); notify('Personagem salvo na Ficha Oficial!'); }} className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${ui.btnPrimary}`}>
              <CheckCircle2 className="w-4 h-4" /> Concluir e Abrir Ficha
            </button>
          )}
        </div>
      </div>
    );
  };

  // ==========================================================================
  // 10. RENDERIZAÇÃO: SUBIDA DE NÍVEL ESTILO BALDUR'S GATE 3

  // ==========================================================================
  // 10. SUBIDA DE NÍVEL
  // ==========================================================================
  const renderLevelUp = () => {
    const targetCls = CLASSES.find(c => c.id === lvlUpClass) || computed.primaryClass;
    const nextClassLvl = char.levels.filter(l => l.classId === targetCls.id).length + 1;
    const isAsi = isAsiLevel(targetCls.id, nextClassLvl);
    const avg = Math.floor(targetCls.hitDie / 2) + 1;
    const modeBtn = (on) => `px-3 py-1.5 rounded-lg text-xs font-bold ${on ? ui.btnPrimary : ui.btnSecondary}`;
    const asiSelect = (val, set) => (
      <select value={val} onChange={e => set(e.target.value)} className={`px-2 py-1 rounded border font-bold ${ui.input}`}>
        {ABILITIES.map(a => <option key={a.key} value={a.key}>{a.label} ({computed.attrs[a.key]})</option>)}
      </select>
    );

    return (
      <div className={`max-w-3xl mx-auto rounded-2xl border-2 p-6 space-y-5 ${ui.sheet}`}>
        <div className="flex items-center justify-between border-b border-current/15 pb-4">
          <div>
            <span className={`text-xs font-bold uppercase ${ui.accent}`}>Nível {computed.totalLevel} → {Math.min(20, computed.totalLevel + 1)}</span>
            <h2 className="text-xl font-serif font-black">Ascensão de Nível Estilo Baldur&apos;s Gate 3</h2>
          </div>
          {char.levels.length > 1 && (
            <button onClick={handleUndoLevel} className="px-3 py-1.5 rounded-lg bg-red-800 text-white text-xs font-bold flex items-center gap-1.5">
              <Undo2 className="w-4 h-4" /> Desfazer Nível
            </button>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase mb-1">1. Classe a Evoluir (ou Multiclasse)</label>
            <select value={lvlUpClass} onChange={e => selectLvlUpClass(e.target.value)} className={`w-full px-3 py-2 rounded-xl border text-sm font-bold ${ui.input}`}>
              {CLASSES.map(c => {
                const cur = char.levels.filter(l => l.classId === c.id).length;
                const req = c.id === 'guerreiro' ? c.primaryAttr.join(' ou ') : c.primaryAttr.join(' e ');
                return <option key={c.id} value={c.id}>{c.name} ({cur > 0 ? `Atual Nv.${cur} → Nv.${cur + 1}` : `Multiclasse Nv.1 — Req: ${req} 13+`})</option>;
              })}
            </select>
          </div>

          <div className={`p-4 rounded-xl border ${ui.box}`}>
            <div className="text-xs font-bold uppercase mb-2">2. Pontos de Vida (d{targetCls.hitDie} + {fmtMod(computed.mods.CON)} CON)</div>
            <div className="flex gap-2">
              <button onClick={() => setLvlUpHpMode('average')} className={modeBtn(lvlUpHpMode === 'average')}>Média Fixa (+{avg} + CON)</button>
              <button
                onClick={() => { setLvlUpRolled(Math.floor(Math.random() * targetCls.hitDie) + 1); setLvlUpHpMode('roll'); }}
                className={`${modeBtn(lvlUpHpMode === 'roll')} flex items-center gap-1`}
              >
                <Dices className="w-4 h-4" /> {lvlUpRolled ? `Rolado: ${lvlUpRolled}` : `Rolar 1d${targetCls.hitDie}`}
              </button>
            </div>
          </div>

          {nextClassLvl === 3 && (
            <div className={`p-4 rounded-xl border ${ui.box}`}>
              <label className="block text-xs font-bold uppercase mb-1">3. Escolha sua Subclasse (Nível 3)</label>
              <select value={lvlUpSub} onChange={e => setLvlUpSub(e.target.value)} className={`w-full px-3 py-2 rounded-lg border text-sm font-bold ${ui.input}`}>
                {targetCls.subclasses.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          )}

          {isAsi && (
            <div className={`p-4 rounded-xl border ${ui.box} space-y-2`}>
              <div className="text-xs font-bold uppercase">Incremento no Valor de Atributo (+1 / +1, máx. 20)</div>
              <div className="flex flex-wrap gap-3 text-xs items-center">
                <span>+1 em:</span>{asiSelect(lvlUpAsi1, setLvlUpAsi1)}
                <span>+1 em:</span>{asiSelect(lvlUpAsi2, setLvlUpAsi2)}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button onClick={() => setActiveTab('sheet')} className={`px-4 py-2 rounded-xl text-xs font-bold ${ui.btnSecondary}`}>Cancelar</button>
            <button onClick={handleConfirmLevelUp} className={`px-5 py-2 rounded-xl text-xs font-bold ${ui.btnPrimary}`}>Confirmar Nível {computed.totalLevel + 1}</button>
          </div>
        </div>
      </div>
    );
  };

  // ==========================================================================
  // 11. FICHA — FRENTE
  // ==========================================================================
  const up = (patch) => setChar(p => ({ ...p, ...patch }));
  const toggleIn = (key, v) => setChar(p => {
    const cur = p[key] || [];
    return { ...p, [key]: cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v] };
  });
  const toggleBtn = (on) => `px-2.5 py-0.5 rounded font-bold ${on ? ui.btnPrimary : ui.btnSecondary}`;
  const tagBtn = (on) => `px-2 py-0.5 rounded text-[10px] font-bold ${on ? ui.btnPrimary : ui.btnSecondary}`;
  const rollDie = (n) => Math.floor(Math.random() * n) + 1;
  const spendUp = (field, next) => up({ [field]: next });

  const renderSheetFront = () => {
    const c = computed;
    const charnelMax = c.necroLvl * 5;
    const charnelRem = Math.max(0, charnelMax - (char.charnelTouchUsed || 0));
    const swMax = c.fighterLvl >= 10 ? 4 : c.fighterLvl >= 4 ? 3 : 2;
    const asMax = c.fighterLvl >= 17 ? 2 : c.fighterLvl >= 2 ? 1 : 0;
    const supMax = c.fighterLvl >= 15 ? 6 : c.fighterLvl >= 7 ? 5 : 4;
    const supDie = c.fighterLvl >= 18 ? 'd12' : c.fighterLvl >= 10 ? 'd10' : 'd8';
    const psiDie = c.fighterLvl >= 17 ? 'd12' : c.fighterLvl >= 11 ? 'd10' : c.fighterLvl >= 5 ? 'd8' : 'd6';
    const lohMax = c.paladinLvl * 5;
    const lohRem = Math.max(0, lohMax - (char.layOnHandsUsed || 0));
    const cdMax = c.paladinLvl >= 11 ? 3 : c.paladinLvl >= 3 ? 2 : 0;
    const aasimarForm = char.sublineage || 'Asas Celestiais';
    const comps = char.companions || [];
    const heal = (n) => Math.min(c.maxHp, char.currentHp + n);
    const posMod = (m) => Math.max(1, m);
    const graftMax = c.necroLvl >= 20 ? 4 : 2;
    const sampleMinion = () => ({ id: `m_${Date.now()}`, name: 'Novo Lacaio', type: 'Morto-Vivo Reanimado', cr: 'ND 1/4', ac: 13, maxHp: 15, currentHp: 15, speed: 9, inCharnelAura: true, attrs: { FOR: 12, DES: 12, CON: 12, INT: 6, SAB: 8, CAR: 5 }, attacks: [{ id: 'a1', name: 'Ataque', bonus: '+3', damage: '1d6+1' }], equipment: [] });
    const setHpOf = (idx, m, d) => setChar(p => ({ ...p, companions: p.companions.map((x, i) => i === idx ? { ...m, currentHp: Math.min(m.maxHp, Math.max(0, m.currentHp + d)) } : x) }));
    const fighterSummary = FIGHTER_SUBCLASSES[c.fighterSub]?.summary;
    const paladinSummary = PALADIN_SUBCLASSES[c.paladinSub]?.summary;
    const necroSummary = NECROMANCER_SUBCLASSES[c.necroSub]?.summary;
    const fs = c.fighterLvl >= 3 ? c.fighterSub : null;
    const ps = c.paladinLvl >= 3 ? c.paladinSub : null;

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* ESQUERDA: ATRIBUTOS, SALVAGUARDAS, PERÍCIAS */}
        <div className="lg:col-span-4 space-y-4">
          <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-2 gap-2">
            {ABILITIES.map(({ key, label }) => (
              <div key={key} className={`p-2.5 rounded-xl border-2 text-center ${ui.box}`}>
                <div className="text-[10px] font-bold uppercase tracking-wider">{label}</div>
                <div className={`text-2xl font-serif font-black my-0.5 ${ui.accent}`}>{fmtMod(c.mods[key])}</div>
                <div className="inline-block px-2.5 py-0.5 rounded-full border border-current/25 text-xs font-bold">{c.attrs[key]}</div>
              </div>
            ))}
          </div>

          <Panel title="Testes de Resistência" right={c.auraOfProtection > 0 && <span className="text-[10px]">Aura +{c.auraOfProtection}</span>} bodyClass="p-2.5 grid grid-cols-2 gap-1.5 text-xs">
            {ABILITIES.map(({ key, label }) => {
              const isProf = c.saveProfs.has(key);
              return (
                <div key={key} className="flex items-center justify-between px-2 py-1 rounded">
                  <div className="flex items-center gap-2"><Diamond active={isProf} /><span className={isProf ? 'font-bold' : ''}>{label}</span></div>
                  <span className="font-bold">{fmtMod(c.mods[key] + (isProf ? c.pb : 0) + c.auraOfProtection)}</span>
                </div>
              );
            })}
          </Panel>

          <Panel title={`Perícias (BP ${fmtMod(c.pb)})`} right={<span className="text-[10px]">♦ Prof / Esp</span>} bodyClass="text-xs">
            <div className="p-2 divide-y divide-current/10">
              {SKILLS.map(sk => {
                const st = c.skillsCalc[sk.key];
                return (
                  <div key={sk.key} className="flex items-center justify-between py-1.5 px-1.5">
                    <div className="flex items-center gap-2">
                      <Diamond
                        active={st.isProf || st.isExp}
                        colorClass={st.isExp ? 'bg-amber-500 border-amber-600' : 'bg-current'}
                        onClick={() => setChar(prev => {
                          const hasP = prev.classSkills.includes(sk.key);
                          const hasE = prev.expertiseSkills.includes(sk.key);
                          if (!hasP) return { ...prev, classSkills: [...prev.classSkills, sk.key] };
                          if (!hasE) return { ...prev, expertiseSkills: [...prev.expertiseSkills, sk.key] };
                          return { ...prev, classSkills: prev.classSkills.filter(x => x !== sk.key), expertiseSkills: prev.expertiseSkills.filter(x => x !== sk.key) };
                        })}
                      />
                      <span className={st.isProf ? 'font-bold' : ''}>{sk.name}</span>
                      <span className={`text-[10px] ${ui.muted}`}>({sk.attr})</span>
                    </div>
                    <span className={`font-bold ${st.isExp ? 'text-amber-600' : ''}`}>{fmtMod(st.bonus)}</span>
                  </div>
                );
              })}
            </div>
            <div className="px-3 py-2 border-t border-current/15 flex items-center justify-between font-bold">
              <span className="flex items-center gap-1.5"><Eye className="w-3.5 h-3.5" /> Percepção Passiva</span>
              <span className={`text-sm ${ui.accent}`}>{c.passivePerception}</span>
            </div>
          </Panel>
        </div>

        {/* CENTRO: COMBATE, PV, RECURSOS DE ESPÉCIE/CLASSE */}
        <div className="lg:col-span-5 space-y-4">
          <div className="grid grid-cols-4 gap-2 text-center">
            <StatBox icon={Shield} value={c.ac} label="Armadura (CA)" />
            <StatBox icon={Dices} value={fmtMod(c.initiative)} label="Iniciativa" />
            <StatBox icon={Flame} value={`${c.speed}m`} label="Deslocamento" />
            <StatBox icon={Award} value={fmtMod(c.pb)} label="Proficiência" />
          </div>

          <div className={`p-4 rounded-xl border-2 space-y-3 ${ui.box}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Heart className={`w-5 h-5 ${ui.accent}`} />
                <div>
                  <div className="text-xs font-bold uppercase">Pontos de Vida</div>
                  <div className="text-2xl font-serif font-black">
                    {char.currentHp} <span className={`text-sm font-normal ${ui.muted}`}>/ {c.maxHp}</span>
                    {char.tempHp > 0 && <span className="ml-2 text-xs px-2 py-0.5 rounded bg-sky-500/20 text-sky-600">+{char.tempHp} Temp</span>}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {[-5, -1, 1, 5].map(d => (
                  <button key={d} onClick={() => up({ currentHp: Math.min(c.maxHp, Math.max(0, char.currentHp + d)) })}
                    className={`px-2 py-1 rounded text-xs font-bold text-white ${d < 0 ? 'bg-red-800/85' : 'bg-emerald-800/85'}`}>
                    {d > 0 ? `+${d}` : d}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-current/15 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold">Contra a Morte:</span>
                <span>Sucessos</span>
                <Pips max={3} used={char.deathSaves.successes} onChange={n => up({ deathSaves: { ...char.deathSaves, successes: n } })} />
                <span className="ml-1">Falhas</span>
                <Pips max={3} used={char.deathSaves.failures} colorClass="bg-red-700 border-red-700" onChange={n => up({ deathSaves: { ...char.deathSaves, failures: n } })} />
              </div>
              <button onClick={() => up({ heroicInspiration: !char.heroicInspiration })} className={`px-2.5 py-1 rounded font-bold flex items-center gap-1 ${char.heroicInspiration ? ui.btnPrimary : ui.btnSecondary}`}>
                <Star className="w-3.5 h-3.5" /> Inspiração
              </button>
            </div>
          </div>

          {/* AASIMAR */}
          {c.species.id === 'aasimar' && (
            <Panel strong icon={Sun} title={`Herança Celestial • Aasimar (${aasimarForm})`} right={<span className="text-[10px]">Truque Luz • Visão no Escuro 18m</span>}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><strong>Mãos Curativas ({c.pb}d4 PV):</strong> <span className={ui.muted}>Ação Bônus cura criatura tocada</span></div>
                <button
                  onClick={() => {
                    if (char.healingHandsUsed) return up({ healingHandsUsed: false });
                    const h = Array.from({ length: c.pb }).reduce(s => s + rollDie(4), 0);
                    up({ healingHandsUsed: true, currentHp: heal(h) });
                    notify(`Mãos Curativas restauraram ${h} PV (${c.pb}d4)!`);
                  }}
                  className={`px-2.5 py-1 rounded font-bold ${char.healingHandsUsed ? 'opacity-50 border border-current' : ui.btnPrimary}`}
                >
                  {char.healingHandsUsed ? 'Usado (Descanso Longo)' : `Curar ${c.pb}d4`}
                </button>
              </div>
              {c.totalLevel >= 3 ? (
                <Sub className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div><strong>Revelação Celestial (Nv.3+):</strong> <span className={ui.muted}>+{c.pb} dano extra/turno (CD {8 + c.pb + c.mods.CAR})</span></div>
                    <button
                      onClick={() => {
                        const next = !char.celestialRevelationActive;
                        up({ celestialRevelationActive: next });
                        notify(next ? `Revelação Celestial (${aasimarForm}) ativada!` : 'Revelação Celestial encerrada.');
                      }}
                      className={toggleBtn(char.celestialRevelationActive)}
                    >
                      {char.celestialRevelationActive ? 'Transformado (Ativa)' : 'Ativar Revelação'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <span className="font-bold text-[11px]">Forma Celestial:</span>
                    <select value={aasimarForm} onChange={e => up({ sublineage: e.target.value })} className={`px-2 py-0.5 rounded border text-[11px] font-bold ${ui.input}`}>
                      <option value="Asas Celestiais">Asas Celestiais (Voo {c.speed}m + Radiante)</option>
                      <option value="Mortalha Necrótica">Mortalha Necrótica (Medo 3m + Necrótico)</option>
                      <option value="Resplendor Interior">Resplendor Interior (Luz + Radiante em Área)</option>
                    </select>
                  </div>
                </Sub>
              ) : (
                <div className={`text-[11px] ${ui.muted}`}>Revelação Celestial será desbloqueada automaticamente no Nível 3.</div>
              )}
            </Panel>
          )}

          {/* NECROMANTE (VSS) */}
          {c.necroLvl > 0 && (
            <Panel strong icon={Skull} title={`Necromante Nv.${c.necroLvl} • ${c.necroSub || 'Sem Tradição'}`} right={<span>Charnel Touch: {charnelRem}/{charnelMax}</span>}>
              <div className="flex flex-wrap items-center gap-2">
                <input type="number" min={1} max={charnelMax} value={touchSpend} onChange={e => setTouchSpend(Number(e.target.value) || 1)} className={`w-16 px-2 py-1 rounded border text-center font-bold ${ui.input}`} />
                <button
                  onClick={() => {
                    if (touchSpend > charnelRem) return notify('Pontos insuficientes!', 'error');
                    up({ charnelTouchUsed: (char.charnelTouchUsed || 0) + touchSpend });
                    notify(`${touchSpend} pts de Charnel Touch gastos.`);
                  }}
                  className={`px-3 py-1 rounded font-bold ${ui.btnPrimary}`}
                >
                  Gastar Charnel Touch
                </button>
                {c.necroLvl >= 3 && (
                  <button
                    onClick={() => {
                      const rec = Math.max(1, rollDie(8) + c.mods.INT);
                      up({ charnelTouchUsed: Math.max(0, (char.charnelTouchUsed || 0) - rec) });
                      notify(`Dark Arcana recuperou ${rec} pts!`);
                    }}
                    className={`px-2.5 py-1 rounded font-bold ${ui.btnSecondary}`}
                  >
                    Dark Arcana (+1d8+INT)
                  </button>
                )}
              </div>

              {c.necroLvl >= 3 && c.necroSub === 'Soberano (Overlord)' && (
                <Sub className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>Charnel Aura (+1/+2/+3 nos Mortos-Vivos):</strong>
                    {!char.charnelAuraActive ? (
                      <div className="flex items-center gap-1.5">
                        <select value={auraSpend} onChange={e => setAuraSpend(Number(e.target.value))} className={`px-2 py-1 rounded border ${ui.input}`}>
                          <option value={5}>5 pts (+1)</option><option value={10}>10 pts (+2)</option><option value={15}>15 pts (+3)</option>
                        </select>
                        <button
                          onClick={() => {
                            if (auraSpend > charnelRem) return notify('Pontos insuficientes para Charnel Aura!', 'error');
                            up({ charnelTouchUsed: (char.charnelTouchUsed || 0) + auraSpend, charnelAuraActive: true, charnelAuraBonus: auraSpend / 5 });
                            notify(`Charnel Aura +${auraSpend / 5} ativada!`);
                          }}
                          className={`px-2.5 py-1 rounded font-bold ${ui.btnPrimary}`}
                        >
                          Ativar Aura
                        </button>
                      </div>
                    ) : (
                      <button onClick={() => up({ charnelAuraActive: false, charnelAuraBonus: 0 })} className={`px-2.5 py-1 rounded font-bold ${ui.btnSecondary}`}>
                        Encerrar Aura (+{char.charnelAuraBonus} Ativa)
                      </button>
                    )}
                  </div>
                  {c.necroLvl >= 10 && (
                    <div className="flex items-center justify-between pt-1 border-t border-current/10">
                      <span>Servos Sacrificiais (Reação redireciona ataque):</span>
                      <button onClick={() => up({ sacrificialThrallsUsed: !char.sacrificialThrallsUsed })} className={`px-2 py-0.5 rounded font-bold ${char.sacrificialThrallsUsed ? 'opacity-50 border border-current' : ui.btnPrimary}`}>
                        {char.sacrificialThrallsUsed ? 'Gasto (Descanso Curto)' : 'Disponível'}
                      </button>
                    </div>
                  )}
                </Sub>
              )}

              {c.necroLvl >= 3 && c.necroSub === 'Médico Cadavérico (Gravewright)' && (
                <Sub className="space-y-1.5">
                  <div className="font-bold">Enxertos Anatômicos (Escolha até {graftMax}):</div>
                  <div className="flex flex-wrap gap-1.5">
                    {SURGICAL_GRAFTS.map(g => {
                      const cur = char.surgicalGrafts || [];
                      const active = cur.includes(g.id);
                      return (
                        <button key={g.id}
                          onClick={() => (active || cur.length < graftMax) ? toggleIn('surgicalGrafts', g.id) : notify(`Limite de ${graftMax} enxertos atingido!`, 'error')}
                          className={`px-2 py-1 rounded text-[11px] font-bold ${active ? ui.btnPrimary : ui.btnSecondary}`}>
                          {g.label}
                        </button>
                      );
                    })}
                  </div>
                </Sub>
              )}

              {c.necroLvl >= 6 && c.necroSub === 'Ceifador Espectral (Reaper)' && (
                <button
                  onClick={() => { up({ charnelTouchUsed: Math.max(0, (char.charnelTouchUsed || 0) - c.pb) }); notify(`Colheita de Almas: +${c.pb} pts de Charnel Touch recuperados!`); }}
                  className={`px-3 py-1 rounded font-bold ${ui.btnPrimary}`}
                >
                  Colheita de Almas (+{c.pb} Charnel Touch ao abater inimigo)
                </button>
              )}

              {c.necroLvl >= 3 && c.necroSub === 'Bruxo de Sangue (Blood Binder)' && (
                <button
                  onClick={() => {
                    const sac = rollDie(6);
                    up({ currentHp: Math.max(1, char.currentHp - sac), charnelTouchUsed: Math.max(0, (char.charnelTouchUsed || 0) - 5) });
                    notify(`Hemomancia: sacrificou ${sac} PV e recuperou 5 pts de Charnel Touch!`);
                  }}
                  className={`px-3 py-1 rounded font-bold ${ui.btnPrimary}`}
                >
                  Hemomancia (-1d6 PV → +5 Charnel Touch)
                </button>
              )}

              {necroSummary && <p className={`text-[11px] ${ui.muted}`}>{necroSummary}</p>}
            </Panel>
          )}

          {/* GUERREIRO */}
          {c.fighterLvl > 0 && (
            <Panel strong icon={Sword} title={`Guerreiro Nv.${c.fighterLvl} • ${c.fighterSub || 'Sem Subclasse'}`}
              right={<span>Crítico: {c.fighterSub === 'Campeão' && c.fighterLvl >= 3 ? (c.fighterLvl >= 15 ? '18–20' : '19–20') : '20'}</span>}>
              <div className="flex flex-wrap gap-4">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold">Retomar Fôlego (1d10+{c.fighterLvl}):</span>
                  <Pips max={swMax} used={char.secondWindUsed} onChange={n => spendUp('secondWindUsed', n)} />
                </div>
                {asMax > 0 && (
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold">Surto de Ação:</span>
                    <Pips max={asMax} used={char.actionSurgeUsed} onChange={n => spendUp('actionSurgeUsed', n)} />
                  </div>
                )}
              </div>

              {fs === 'Mestre de Batalha' && (
                <Sub className="space-y-2">
                  <div className="flex items-center justify-between">
                    <strong>Dados de Superioridade ({supDie} • CD {8 + c.pb + Math.max(c.mods.FOR, c.mods.DES)}):</strong>
                    <Pips max={supMax} used={char.superiorityDiceUsed} onChange={n => spendUp('superiorityDiceUsed', n)} />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {BATTLEMASTER_MANEUVERS.map(m => (
                      <button key={m} onClick={() => toggleIn('selectedManeuvers', m)} className={tagBtn((char.selectedManeuvers || []).includes(m))}>{m}</button>
                    ))}
                  </div>
                </Sub>
              )}

              {fs === 'Guerreiro Psiônico' && (
                <Sub className="flex items-center justify-between">
                  <strong>Energia Psiônica ({psiDie} • CD {8 + c.pb + c.mods.INT}):</strong>
                  <Pips max={c.pb * 2} used={char.psiDiceUsed} onChange={n => spendUp('psiDiceUsed', n)} />
                </Sub>
              )}

              {fs === 'Cavaleiro Eco (EGW)' && (
                <Sub className="flex flex-wrap items-center justify-between gap-2">
                  <button onClick={() => up({ echoActive: !char.echoActive })} className={toggleBtn(char.echoActive)}>
                    {char.echoActive ? `Eco Manifestado (CA ${14 + c.pb})` : 'Manifestar Eco'}
                  </button>
                  <div className="flex items-center gap-1">
                    <span className="font-bold">Encarnar Eco:</span>
                    <Pips max={posMod(c.mods.CON)} used={char.echoUnleashUsed} onChange={n => spendUp('echoUnleashUsed', n)} />
                  </div>
                </Sub>
              )}

              {fs === 'Cavaleiro Rúnico (TCE)' && (
                <Sub className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <strong>Poder do Gigante (+{c.fighterLvl >= 18 ? '1d10' : c.fighterLvl >= 10 ? '1d8' : '1d6'} dano):</strong>
                    <Pips max={c.pb} used={char.giantMightUsed} onChange={n => spendUp('giantMightUsed', n)} />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {RUNE_KNIGHT_RUNES.map(r => (
                      <button key={r.id} title={r.passive} onClick={() => toggleIn('selectedRunes', r.id)} className={tagBtn((char.selectedRunes || []).includes(r.id))}>{r.name}</button>
                    ))}
                  </div>
                </Sub>
              )}

              {fs === 'Samurai (XGE)' && (() => {
                const temp = c.fighterLvl >= 15 ? 15 : c.fighterLvl >= 10 ? 10 : 5;
                return (
                  <Sub className="flex items-center justify-between">
                    <strong>Espírito Lutador (Vantagem + {temp} PV Temp):</strong>
                    <Pips max={3} used={char.fightingSpiritUsed} onChange={n => up({ fightingSpiritUsed: n, ...(n > (char.fightingSpiritUsed || 0) ? { tempHp: Math.max(char.tempHp, temp) } : {}) })} />
                  </Sub>
                );
              })()}

              {fighterSummary && <p className={`text-[11px] ${ui.muted}`}>{fighterSummary}</p>}
            </Panel>
          )}

          {/* PALADINO */}
          {c.paladinLvl > 0 && (
            <Panel strong icon={Shield} title={`Paladino Nv.${c.paladinLvl} • ${c.paladinSub || 'Sem Juramento'}`} right={<span>Cura pelas Mãos: {lohRem}/{lohMax}</span>}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold">Cura pelas Mãos:</span>
                  {[5, 10, 15].map(amt => (
                    <button key={amt} disabled={lohRem < amt}
                      onClick={() => { up({ layOnHandsUsed: (char.layOnHandsUsed || 0) + amt, currentHp: heal(amt) }); notify(`Cura pelas Mãos curou ${amt} PV!`); }}
                      className={`px-2 py-0.5 rounded font-bold ${ui.btnPrimary} disabled:opacity-40`}>
                      -{amt} PV
                    </button>
                  ))}
                </div>
                {cdMax > 0 && (
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold">Canalizar Divindade:</span>
                    <Pips max={cdMax} used={char.channelDivinityUsed} onChange={n => spendUp('channelDivinityUsed', n)} />
                  </div>
                )}
              </div>

              {c.paladinLvl >= 6 && (
                <Sub className="flex flex-wrap justify-between gap-2">
                  <span><strong>Aura de Proteção ({c.paladinLvl >= 18 ? '9m' : '3m'}):</strong> +{c.auraOfProtection} aplicado nos TR</span>
                  {c.paladinLvl >= 10 && <span><strong>Aura de Coragem:</strong> Imune a Medo</span>}
                  {c.paladinLvl >= 11 && <span><strong>Golpes Radiantes:</strong> +1d8 Radiante</span>}
                </Sub>
              )}

              {ps === 'Juramento da Devoção' && (
                <Sub className="flex items-center justify-between">
                  <span><strong>Arma Sagrada:</strong> +{posMod(c.mods.CAR)} nas jogadas de ataque com arma</span>
                  <button onClick={() => up({ sacredWeaponActive: !char.sacredWeaponActive })} className={toggleBtn(char.sacredWeaponActive)}>{char.sacredWeaponActive ? 'Ativa (+CAR)' : 'Ativar'}</button>
                </Sub>
              )}

              {ps === 'Juramento da Glória' && (
                <Sub className="flex items-center justify-between">
                  <span><strong>Punição Inspiradora:</strong> 2d8 + {c.paladinLvl} PV Temp aos aliados</span>
                  <button
                    onClick={() => { const t = rollDie(8) + rollDie(8) + c.paladinLvl; up({ tempHp: Math.max(char.tempHp, t) }); notify(`Punição Inspiradora concedeu ${t} PV Temporários!`); }}
                    className={`px-2.5 py-0.5 rounded font-bold ${ui.btnPrimary}`}>
                    Conceder PV Temp
                  </button>
                </Sub>
              )}

              {ps === 'Juramento da Vingança' && (
                <Sub className="flex items-center justify-between">
                  <span><strong>Voto de Inimizade:</strong> Vantagem em todos os ataques contra o alvo jurado</span>
                  <button onClick={() => up({ vowOfEnmityActive: !char.vowOfEnmityActive })} className={toggleBtn(char.vowOfEnmityActive)}>{char.vowOfEnmityActive ? 'Alvo Marcado' : 'Marcar Alvo'}</button>
                </Sub>
              )}

              {c.paladinLvl >= 7 && c.paladinSub === 'Quebrador de Juramentos (DMG)' && (
                <Sub className="font-bold">Aura de Ódio Ativa: +{posMod(c.mods.CAR)} automático em todos os danos corpo a corpo!</Sub>
              )}

              {paladinSummary && <p className={`text-[11px] ${ui.muted}`}>{paladinSummary}</p>}
            </Panel>
          )}

          {/* ARMAS & ATAQUES */}
          <Panel title="Armas & Ataques" bodyClass="p-2.5 space-y-1.5 text-xs">
            {(char.items || []).filter(i => i.equipped && i.damage).map(w => {
              const sacred = (ps === 'Juramento da Devoção' && char.sacredWeaponActive) ? posMod(c.mods.CAR) : 0;
              const hate = (c.paladinLvl >= 7 && c.paladinSub === 'Quebrador de Juramentos (DMG)') ? posMod(c.mods.CAR) : 0;
              const radiant = c.paladinLvl >= 11 ? ' + 1d8 Radiante' : '';
              const celestial = (c.species.id === 'aasimar' && char.celestialRevelationActive) ? ` + ${c.pb} Celestial` : '';
              return (
                <div key={w.id} className="flex items-center justify-between p-2 rounded border border-current/15">
                  <div>
                    <div className="font-bold">{w.name}</div>
                    {w.notes && <div className={`text-[10px] ${ui.muted}`}>{w.notes}</div>}
                  </div>
                  <div className="text-right">
                    <span className="px-2 py-0.5 rounded bg-current/10 font-bold mr-1.5">{fmtMod(Math.max(c.mods.FOR, c.mods.DES) + c.pb + sacred)}</span>
                    <span className="font-bold">{w.damage}{hate > 0 ? `+${hate}` : ''}{w.extraDamage ? ` + ${w.extraDamage}` : ''}{radiant}{celestial}</span>
                  </div>
                </div>
              );
            })}
            {c.necroLvl >= 3 && c.necroSub === 'Ceifador Espectral (Reaper)' && (
              <div className="flex items-center justify-between p-2 rounded border border-current/15 bg-current/5">
                <div><div className="font-bold">Foice Espectral (Subclasse)</div><div className={`text-[10px] ${ui.muted}`}>Usa Inteligência • Alcance 3m</div></div>
                <div><span className="px-2 py-0.5 rounded bg-current/10 font-bold mr-1.5">{fmtMod(c.mods.INT + c.pb)}</span><span className="font-bold">1d10{fmtMod(c.mods.INT)} Necrótico</span></div>
              </div>
            )}
          </Panel>
        </div>

        {/* DIREITA: TREINAMENTOS, TALENTOS, LACAIOS */}
        <div className="lg:col-span-3 space-y-4">
          <Panel title="Treinamento em Equipamentos" bodyClass="p-3 space-y-2 text-xs">
            <div>
              <div className="font-bold mb-1">Treinamento de Armadura:</div>
              <div className="grid grid-cols-2 gap-1.5">
                {['Leve', 'Média', 'Pesada', 'Escudos'].map(arm => (
                  <div key={arm} className="flex items-center gap-1.5"><Diamond active={c.armorSet.has(arm)} /><span>{arm}</span></div>
                ))}
              </div>
            </div>
            <div className="pt-2 border-t border-current/10"><strong>Armas:</strong> <span className={ui.muted}>{c.primaryClass.weaponTraining}</span></div>
            <div><strong>Ferramentas:</strong> <span className={ui.muted}>{c.primaryClass.toolTraining}</span></div>
          </Panel>

          <Panel title="Características, Resistências & Talentos" bodyClass="p-3 space-y-2 text-xs max-h-60 overflow-y-auto">
            <div>
              <div className="font-bold">{c.species.name} {char.sublineage ? `(${char.sublineage})` : ''}</div>
              <p className={ui.muted}>{c.species.traits.join(' • ')}</p>
            </div>
            {c.resistances.length > 0 && (
              <div className="pt-2 border-t border-current/10">
                <div className="font-bold">Resistências & Imunidades:</div>
                <p className={ui.muted}>{c.resistances.join(', ')}</p>
              </div>
            )}
            {c.feats.map(f => (
              <div key={f.name} className="pt-2 border-t border-current/10">
                <div className="font-bold">Talento: {f.name}</div>
                <p className={ui.muted}>{f.desc}</p>
              </div>
            ))}
            {c.feats.some(f => f.effect === 'lucky_pb') && (
              <div className="pt-2 border-t border-current/10 flex items-center justify-between">
                <span className="font-bold">Pontos de Sorte:</span>
                <Pips max={c.pb} used={char.luckyUsed} onChange={n => spendUp('luckyUsed', n)} />
              </div>
            )}
          </Panel>

          <Panel title={`Lacaios & Familiares (${comps.length}/${MAX_MINIONS})`} icon={Users} bodyClass="p-2.5 space-y-2 text-xs"
            right={comps.length < MAX_MINIONS && <button onClick={() => setMinionModal(sampleMinion())} className="p-0.5 rounded hover:bg-current/10"><Plus className="w-4 h-4" /></button>}>
            <div className="flex flex-wrap gap-1">
              {FAMILIAR_PRESETS.map(p => (
                <button key={p.presetName} disabled={comps.length >= MAX_MINIONS}
                  onClick={() => { up({ companions: [...comps, { ...p, id: `m_${Date.now()}`, name: p.presetName, currentHp: p.maxHp, inCharnelAura: true }] }); notify(`${p.presetName} invocado!`); }}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${ui.btnSecondary} disabled:opacity-40`}>
                  + {p.presetName.split(' ')[0]}
                </button>
              ))}
            </div>
            {comps.map((m, idx) => {
              const aura = (char.charnelAuraActive && m.inCharnelAura && m.type.includes('Morto-Vivo')) ? (char.charnelAuraBonus || 0) : 0;
              return (
                <div key={m.id} className="p-2.5 rounded-lg border border-current/15 space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold">{m.name}</span>
                    <div className="flex items-center gap-1">
                      <button onClick={() => setMinionModal({ ...m })} className="opacity-70 hover:opacity-100"><Edit3 className="w-3 h-3" /></button>
                      <button onClick={() => up({ companions: comps.filter(x => x.id !== m.id) })} className="text-red-600"><Trash2 className="w-3 h-3" /></button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span>CA: <strong>{m.ac + aura}</strong> {aura > 0 && `(+${aura})`}</span>
                    <div className="flex items-center gap-1">
                      <span>PV:</span>
                      <button onClick={() => setHpOf(idx, m, -1)} className="px-1 border border-current/25 rounded">-</button>
                      <strong>{m.currentHp}/{m.maxHp}</strong>
                      <button onClick={() => setHpOf(idx, m, 1)} className="px-1 border border-current/25 rounded">+</button>
                    </div>
                  </div>
                  {(m.attacks || []).map(a => (
                    <div key={a.id} className={`text-[10px] ${ui.muted}`}>• {a.name}: <strong>{a.bonus}</strong> ({a.damage}{aura > 0 ? ` +${aura} Aura` : ''})</div>
                  ))}
                </div>
              );
            })}
          </Panel>
        </div>
      </div>
    );
  };

  // ==========================================================================
  // 12. FICHA — VERSO
  // ==========================================================================
  const renderSheetBack = () => {
    const c = computed;
    const subSpells = [
      ...(NECROMANCER_SUBCLASSES[c.necroSub]?.alwaysPrepared || []),
      ...(PALADIN_SUBCLASSES[c.paladinSub]?.alwaysPrepared || [])
    ];
    const subClassRefLvl = c.paladinLvl > 0 ? c.paladinLvl : c.necroLvl;
    const ZERO_MODS = { FOR: 0, DES: 0, CON: 0, INT: 0, SAB: 0, CAR: 0, CA: 0, PV: 0, speed: 0, spellAtk: 0 };
    const items = char.items || [];
    const mapItem = (id, patch) => up({ items: items.map(x => x.id === id ? { ...x, ...patch } : x) });
    const casterStat = (label, value, accent) => (
      <div><div className="text-[10px] font-bold uppercase">{label}</div><div className={`text-lg font-serif font-black ${accent ? ui.accent : ''}`}>{value}</div></div>
    );

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-4">
          <div className={`p-3.5 rounded-xl border-2 grid grid-cols-4 gap-2 text-center ${ui.box}`}>
            {casterStat('Atributo', c.spellAttr)}
            {casterStat('Modificador', fmtMod(c.spellMod))}
            {casterStat('CD Resistência', c.spellDc, true)}
            {casterStat('Ataque Mágico', fmtMod(c.spellAtk), true)}
          </div>

          <Panel title="Espaços de Magia (1º ao 9º Círculo) & Magia de Pacto" bodyClass="p-3 grid grid-cols-3 sm:grid-cols-5 gap-2 text-xs">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => {
              const max = c.slotsMax[n] || 0;
              return (
                <div key={n} className={`p-2 rounded border border-current/15 text-center ${max === 0 ? 'opacity-40' : ''}`}>
                  <div className="font-bold mb-1">{n}º Círculo</div>
                  <div className="flex justify-center min-h-[14px]">
                    {max === 0 ? <span className="text-[10px]">—</span> : <Pips max={max} used={char.usedSlots?.[n] || 0} onChange={v => up({ usedSlots: { ...(char.usedSlots || {}), [n]: v } })} />}
                  </div>
                </div>
              );
            })}
            {c.pactSlots.count > 0 && (
              <div className="p-2 rounded border border-purple-500/50 text-center">
                <div className="font-bold mb-1 text-purple-600">Pacto ({c.pactSlots.circle}º)</div>
                <div className="flex justify-center"><Pips max={c.pactSlots.count} used={char.usedPactSlots || 0} onChange={v => up({ usedPactSlots: v })} /></div>
              </div>
            )}
          </Panel>

          {subSpells.length > 0 && (
            <div className={`p-3 rounded-xl border ${ui.box} text-xs space-y-1`}>
              <div className="font-bold uppercase text-[11px]">Magias Sempre Preparadas — {c.paladinSub || c.necroSub}:</div>
              {subSpells.map(grp => (
                <div key={grp.level} className={subClassRefLvl >= grp.level ? '' : 'opacity-45'}><strong>Nv.{grp.level}:</strong> {grp.spells.join(', ')}</div>
              ))}
            </div>
          )}

          <Panel title="Truques & Magias Preparadas" right={<span>♦C Conc. • ♦R Ritual • ♦M Mat.</span>} bodyClass="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-current/15 text-[10px] uppercase">
                  <th className="p-2">Círculo</th><th className="p-2">Magia</th><th className="p-2">Tempo / Alcance</th>
                  <th className="p-2 text-center">C / R / M</th><th className="p-2 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-current/10">
                {SPELLS_CATALOG.map(sp => {
                  const innate = sp.id === 'luz' && c.species.id === 'aasimar';
                  const key = sp.level === 0 ? 'selectedCantrips' : 'selectedSpells';
                  const known = innate || char[key].includes(sp.id);
                  const flags = `${sp.c ? '♦C ' : ''}${sp.r ? '♦R ' : ''}${sp.m ? '♦M' : ''}` || '—';
                  return (
                    <tr key={sp.id} className={known ? '' : 'opacity-60'}>
                      <td className="p-2 font-bold">{sp.level === 0 ? 'Truque' : `${sp.level}º`}</td>
                      <td className="p-2">
                        <div className="flex items-center gap-1.5"><Diamond active={known} onClick={() => toggleIn(key, sp.id)} /><span className="font-bold">{sp.name}</span></div>
                        <div className={`text-[10px] ${ui.muted}`}>{sp.dice} — {sp.notes}</div>
                      </td>
                      <td className="p-2 text-[11px]">{sp.time}<br /><span className={ui.muted}>{sp.range}</span></td>
                      <td className="p-2 text-center font-bold text-[10px]">{flags}</td>
                      <td className="p-2 text-right">
                        <button
                          onClick={() => { if (sp.level === 0) notify(`Truque ${sp.name} conjurado!`); else { setCastModal(sp); setCastCircle(sp.level); } }}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold ${ui.btnPrimary}`}>
                          Conjurar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Panel>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <Panel icon={Backpack} title={`Equipamentos & Sintonização (${c.attunedCount}/3)`} bodyClass=""
            right={
              <button onClick={() => setItemModal({ id: `it_${Date.now()}`, name: '', slot: 'Arma', equipped: true, attuned: false, damage: '1d8', extraDamage: '', modifiers: { ...ZERO_MODS }, notes: '' })}
                className={`px-2 py-0.5 rounded text-[11px] font-bold flex items-center gap-1 normal-case ${ui.btnPrimary}`}>
                <Plus className="w-3 h-3" /> Item
              </button>
            }>
            <div className="p-3 space-y-2 text-xs">
              {items.map(it => (
                <div key={it.id} className="flex items-center justify-between p-2 rounded-lg border border-current/15">
                  <div className="flex items-center gap-2">
                    <Diamond active={it.equipped} title="Equipado" onClick={() => mapItem(it.id, { equipped: !it.equipped })} />
                    <div>
                      <div className="font-bold">{it.name} <span className={`text-[10px] font-normal ${ui.muted}`}>({it.slot})</span></div>
                      <div className={`text-[10px] ${ui.muted}`}>{it.damage} {it.extraDamage ? `+ ${it.extraDamage}` : ''} {it.notes}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => (!it.attuned && c.attunedCount >= 3) ? notify('Limite de 3 itens sintonizados!', 'error') : mapItem(it.id, { attuned: !it.attuned })}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${it.attuned ? 'bg-amber-500/20 border-amber-600 text-amber-700' : 'opacity-45 border-current'}`}>
                      ♦Sint
                    </button>
                    <button onClick={() => setItemModal({ ...it })} className="opacity-70 hover:opacity-100"><Edit3 className="w-3.5 h-3.5" /></button>
                    <button onClick={() => up({ items: items.filter(x => x.id !== it.id) })} className="text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
            <div className="p-2.5 border-t border-current/15 grid grid-cols-5 gap-1.5 text-center text-xs">
              {['pc', 'pp', 'pe', 'po', 'pl'].map(k => (
                <div key={k} className="p-1.5 rounded border border-current/15">
                  <div className="text-[10px] font-bold">{k.toUpperCase()}</div>
                  <input type="number" min={0} value={char.currency?.[k] ?? 0}
                    onChange={e => up({ currency: { ...char.currency, [k]: Math.max(0, Number(e.target.value) || 0) } })}
                    className={`w-full mt-0.5 text-center rounded border text-xs font-bold py-0.5 ${ui.input}`} />
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Aparência, Personalidade & Idiomas" bodyClass="p-3 space-y-2 text-xs">
            <div style={ui.gridBg} className="space-y-2">
              {[['languages', 'Idiomas:', 1], ['appearance', 'Aparência:', 2], ['backstory', 'Personalidade & História:', 3]].map(([f, label, rows]) => (
                <div key={f}>
                  <label className="font-bold block mb-0.5">{label}</label>
                  {rows === 1
                    ? <input type="text" value={char[f]} onChange={e => up({ [f]: e.target.value })} className={`w-full px-2 py-1 rounded border ${ui.input}`} />
                    : <textarea rows={rows} value={char[f]} onChange={e => up({ [f]: e.target.value })} className={`w-full px-2 py-1 rounded border ${ui.input}`} />}
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    );
  };

  // ==========================================================================
  // 13. RENDERIZAÇÃO PRINCIPAL & MODAIS
  // ==========================================================================
  const classSummary = [...new Set(char.levels.map(l => l.classId))]
    .map(cid => `${CLASSES.find(x => x.id === cid)?.name || cid} ${char.levels.filter(l => l.classId === cid).length}`)
    .join(' / ');

  const tabBtn = (id, onClick, Icon, label) => (
    <button onClick={onClick} className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ${activeTab === id ? ui.btnPrimary : ui.btnSecondary}`}>
      <Icon className="w-3.5 h-3.5" /> {label}
    </button>
  );
  const viewBtn = (id, Icon, label) => (
    <button onClick={() => setSheetView(id)} className={`px-3 py-2 text-xs font-bold flex items-center gap-1.5 ${sheetView === id ? ui.btnPrimary : ui.btnSecondary}`}>
      <Icon className="w-3.5 h-3.5" /> {label}
    </button>
  );
  const fld = `w-full px-2.5 py-1.5 rounded border ${ui.input}`;
  const modalActions = (onCancel, onSave, label) => (
    <div className="flex justify-end gap-2 pt-2">
      <button onClick={onCancel} className={`px-4 py-2 rounded-xl font-bold ${ui.btnSecondary}`}>Cancelar</button>
      <button onClick={onSave} className={`px-4 py-2 rounded-xl font-bold ${ui.btnPrimary}`}>{label}</button>
    </div>
  );
  const upsert = (list, obj) => list.some(x => x.id === obj.id) ? list.map(x => x.id === obj.id ? obj : x) : [...list, obj];

  return (
    <UiCtx.Provider value={ui}>
      <div className={`min-h-screen transition-colors pb-14 ${ui.page}`}>
        {toast && (
          <div className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl shadow-2xl border text-xs font-bold flex items-center gap-2 ${
            toast.type === 'error' ? 'bg-red-950 border-red-600 text-red-200' : 'bg-stone-900 border-amber-500/50 text-amber-200'}`}>
            <Sparkles className="w-4 h-4" /><span>{toast.msg}</span>
          </div>
        )}

        <header className={`sticky top-0 z-40 border-b backdrop-blur-md px-4 py-2.5 print:hidden ${isParchment ? 'bg-[#e4d3b6]/95 border-[#8b6a4e]' : 'bg-[#18161d]/95 border-[#3d3347]'}`}>
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Crown className={`w-6 h-6 ${ui.accent}`} />
              <h1 className="font-serif font-black text-base sm:text-lg leading-tight">
                Grimório Digital D&D 5.5 <span className="text-xs font-normal opacity-75">(PHB 2024 + VSS)</span>
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {tabBtn('creator', () => { setActiveTab('creator'); setCreatorStep(1); }, User, 'Criador (5 Etapas)')}
              {tabBtn('sheet', () => setActiveTab('sheet'), Scroll, 'Ficha Oficial')}
              {tabBtn('levelup', () => { selectLvlUpClass(char.classId); setLvlUpSub(char.subclass || ''); setActiveTab('levelup'); }, ArrowUpCircle, 'Subir Nível (BG3)')}
              <button onClick={handleShortRest} className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ${ui.btnSecondary}`} title="Descanso Curto"><Coffee className="w-3.5 h-3.5" /> Curto</button>
              <button onClick={handleLongRest} className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ${ui.btnSecondary}`} title="Descanso Longo"><Moon className="w-3.5 h-3.5" /> Longo</button>
              <button onClick={() => setTheme(isParchment ? 'dark' : 'parchment')} className={`p-1.5 rounded-lg ${ui.btnSecondary}`} title="Alternar Tema Pergaminho / Sombrio">{isParchment ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}</button>
              <button onClick={exportJson} className={`p-1.5 rounded-lg ${ui.btnSecondary}`} title="Exportar JSON"><Download className="w-4 h-4" /></button>
              <label className={`p-1.5 rounded-lg cursor-pointer ${ui.btnSecondary}`} title="Importar JSON">
                <Upload className="w-4 h-4" />
                <input type="file" accept=".json" onChange={importJson} className="hidden" />
              </label>
              <button onClick={() => window.print()} className={`p-1.5 rounded-lg ${ui.btnSecondary}`} title="Imprimir / PDF"><Printer className="w-4 h-4" /></button>
            </div>
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-3 sm:px-6 pt-5">
          {activeTab === 'creator' && renderCreator()}
          {activeTab === 'levelup' && renderLevelUp()}
          {activeTab === 'sheet' && (
            <div className={`rounded-2xl border-2 p-4 sm:p-6 ${ui.sheet}`}>
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-5 border-b-2 border-current/20">
                <div>
                  <div className="flex items-center gap-2">
                    <input type="text" value={char.name} onChange={e => up({ name: e.target.value })} className="text-2xl sm:text-3xl font-serif font-black bg-transparent border-b border-transparent focus:border-current outline-none" />
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${ui.btnPrimary}`}>Nível {computed.totalLevel}</span>
                  </div>
                  <p className={`text-xs sm:text-sm mt-0.5 ${ui.muted}`}>
                    {computed.species.name} {char.sublineage ? `(${char.sublineage})` : ''} • {classSummary} {char.subclass ? `(${char.subclass})` : ''} • {computed.background.name} • {char.alignment}
                  </p>
                </div>
                <div className="flex rounded-xl overflow-hidden border border-current/25">
                  {viewBtn('front', Shield, 'Frente')}
                  {viewBtn('back', BookOpen, 'Verso')}
                  {viewBtn('both', Scroll, 'Ambas')}
                </div>
              </div>
              {sheetView === 'front' && renderSheetFront()}
              {sheetView === 'back' && renderSheetBack()}
              {sheetView === 'both' && (
                <div className="space-y-8">
                  {renderSheetFront()}
                  <div className="border-t-2 border-dashed border-current/25 pt-6">{renderSheetBack()}</div>
                </div>
              )}
            </div>
          )}
        </main>

        {castModal && (
          <Modal title={`Conjurar ${castModal.name}`} onClose={() => setCastModal(null)}>
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(computed.slotsMax).filter(([n]) => Number(n) >= castModal.level).map(([n, max]) => {
                const rem = Math.max(0, max - (char.usedSlots?.[n] || 0));
                return (
                  <button key={n} disabled={rem === 0} onClick={() => setCastCircle(Number(n))}
                    className={`p-2 rounded-xl border text-xs font-bold ${rem === 0 ? 'opacity-35' : castCircle === Number(n) ? ui.btnPrimary : ui.btnSecondary}`}>
                    {n}º Círculo ({rem}/{max})
                  </button>
                );
              })}
            </div>
            {modalActions(() => setCastModal(null), () => {
              const used = char.usedSlots?.[castCircle] || 0;
              if (used >= (computed.slotsMax[castCircle] || 0)) return notify('Sem espaços disponíveis neste círculo!', 'error');
              up({ usedSlots: { ...(char.usedSlots || {}), [castCircle]: used + 1 } });
              setCastModal(null);
              notify(`${castModal.name} conjurada no ${castCircle}º círculo!`);
            }, 'Confirmar Conjuração')}
          </Modal>
        )}

        {itemModal && (
          <Modal title="Configurar Equipamento" size="max-w-lg" onClose={() => setItemModal(null)}>
            <div className="grid grid-cols-2 gap-2">
              {[['name', 'Nome'], ['damage', 'Dano Base'], ['extraDamage', 'Dano Extra']].map(([f, label]) => (
                <div key={f}><label className="font-bold block mb-1">{label}</label><input type="text" value={itemModal[f]} onChange={e => setItemModal({ ...itemModal, [f]: e.target.value })} className={fld} /></div>
              ))}
              <div>
                <label className="font-bold block mb-1">Slot</label>
                <select value={itemModal.slot} onChange={e => setItemModal({ ...itemModal, slot: e.target.value })} className={fld}>
                  {['Cabeça', 'Peitoral', 'Mãos', 'Pernas', 'Arma', 'Cajado', 'Mochila'].map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-5 gap-1.5 text-center">
              {['FOR', 'DES', 'CON', 'INT', 'SAB', 'CAR', 'CA', 'PV', 'speed', 'spellAtk'].map(k => (
                <div key={k} className="p-1 rounded border border-current/20">
                  <div className="text-[10px] font-bold">{k}</div>
                  <input type="number" value={itemModal.modifiers[k] || 0} onChange={e => setItemModal({ ...itemModal, modifiers: { ...itemModal.modifiers, [k]: Number(e.target.value) } })} className="w-full bg-transparent text-center font-bold" />
                </div>
              ))}
            </div>
            {modalActions(() => setItemModal(null), () => {
              if (!itemModal.name.trim()) return notify('Informe o nome do item.', 'error');
              up({ items: upsert(char.items, itemModal) });
              setItemModal(null);
              notify('Equipamento salvo!');
            }, 'Salvar Item')}
          </Modal>
        )}

        {minionModal && (
          <Modal title="Configurar Familiar / Servo" onClose={() => setMinionModal(null)}>
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2"><label className="font-bold block mb-1">Nome</label><input type="text" value={minionModal.name} onChange={e => setMinionModal({ ...minionModal, name: e.target.value })} className={fld} /></div>
              <div><label className="font-bold block mb-1">CA</label><input type="number" value={minionModal.ac} onChange={e => setMinionModal({ ...minionModal, ac: Number(e.target.value) })} className={fld} /></div>
              <div><label className="font-bold block mb-1">PV Máximo</label><input type="number" value={minionModal.maxHp} onChange={e => { const v = Math.max(1, Number(e.target.value)); setMinionModal({ ...minionModal, maxHp: v, currentHp: v }); }} className={fld} /></div>
            </div>
            <label className="flex items-center gap-2 font-bold">
              <input type="checkbox" checked={Boolean(minionModal.inCharnelAura)} onChange={e => setMinionModal({ ...minionModal, inCharnelAura: e.target.checked })} />
              Recebe bônus da Charnel Aura (Morto-Vivo a até 9m)
            </label>
            {modalActions(() => setMinionModal(null), () => {
              up({ companions: upsert(char.companions || [], minionModal) });
              setMinionModal(null);
              notify('Servo / Familiar salvo!');
            }, 'Salvar')}
          </Modal>
        )}
      </div>
    </UiCtx.Provider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GrimorioApp />
    </ErrorBoundary>
  );
}
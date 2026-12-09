// Tipos das linhas usadas pela interface (espelham as migrações em supabase/migrations).
export type Papel = "admin" | "diretoria" | "financeiro" | "comercial" | "mentor" | "consultor";
export type MeioPagamento = "pix" | "boleto" | "cartao";

export const ROTULO_PAPEL: Record<Papel, string> = {
  admin: "Administrador",
  diretoria: "Diretoria",
  financeiro: "Financeiro",
  comercial: "Comercial",
  mentor: "Mentor",
  consultor: "Consultor",
};

export const ROTULO_MEIO: Record<MeioPagamento, string> = { pix: "PIX", boleto: "Boleto", cartao: "Cartão de crédito" };

export const ROTULO_TIPO_SERVICO: Record<string, string> = {
  consultoria: "Consultoria",
  mentoria_individual: "Mentoria individual",
  mentoria_grupo: "Mentoria em grupo",
  assessoria: "Assessoria",
  programa: "Programa",
  treinamento: "Treinamento",
  workshop: "Workshop",
  projeto: "Projeto",
};

export const ROTULO_COBRANCA: Record<string, string> = {
  hora: "Por hora",
  projeto: "Por projeto",
  recorrencia: "Recorrente",
  sessao: "Por sessão",
  pacote: "Pacote",
};

export interface Perfil {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  ativo: boolean;
}

export interface Cliente {
  id: string;
  tipo: "PF" | "PJ";
  nome: string;
  nome_fantasia: string | null;
  documento: string | null;
  email: string | null;
  telefone: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  segmento: string | null;
  origem: string | null;
  observacoes: string | null;
  ativo: boolean;
  created_at: string;
}

export interface Contrato {
  id: string;
  numero: string;
  cliente_id: string;
  servico_id: string | null;
  descricao: string | null;
  valor_total: number;
  data_inicio: string;
  data_fim: string | null;
  horas_contratadas: number | null;
  sessoes_contratadas: number | null;
  meio_pagamento: MeioPagamento;
  num_parcelas: number;
  primeiro_vencimento: string;
  status: "rascunho" | "ativo" | "encerrado" | "cancelado";
  motivo_cancelamento: string | null;
  observacoes: string | null;
}

export interface ParcelaView {
  id: string;
  contrato_id: string;
  contrato_numero: string;
  cliente_id: string;
  cliente_nome: string;
  numero: number;
  vencimento: string;
  valor: number;
  valor_recebido: number;
  saldo: number;
  meio_pagamento: MeioPagamento;
  status: "aberta" | "parcial" | "paga" | "cancelada";
  vencida: boolean;
  dias_atraso: number;
  nfse_numero: string | null;
}

export interface MentoriaSaldo {
  id: string;
  cliente_id: string;
  cliente_nome: string;
  contrato_id: string | null;
  programa_id: string | null;
  programa_nome: string | null;
  mentor_id: string | null;
  mentor_nome: string | null;
  mentorado_nome: string;
  mentorado_email: string | null;
  objetivo: string | null;
  sessoes_contratadas: number;
  sessoes_consumidas: number;
  sessoes_agendadas: number;
  saldo_sessoes: number;
  proxima_sessao: string | null;
  data_inicio: string;
  data_fim: string | null;
  status: "ativa" | "pausada" | "concluida" | "cancelada";
}

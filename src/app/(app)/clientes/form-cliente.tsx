import { Campo, Grade } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import type { Cliente } from "@/lib/tipos";
import { documento as fmtDoc } from "@/lib/formato";

const ORIGENS = ["Tráfego Pago", "Indicação", "Recompra", "Orgânico", "Evento", "Outbound", "Outra"];

export function FormCliente({ acao, cliente }: { acao: (fd: FormData) => Promise<void>; cliente?: Cliente }) {
  return (
    <form action={acao} className="space-y-6 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <Grade colunas={3}>
        <Campo rotulo="Tipo">
          <select name="tipo" defaultValue={cliente?.tipo ?? "PJ"} required>
            <option value="PJ">Pessoa jurídica</option>
            <option value="PF">Pessoa física</option>
          </select>
        </Campo>
        <Campo rotulo="Nome ou razão social" className="sm:col-span-2">
          <input name="nome" defaultValue={cliente?.nome} required minLength={2} />
        </Campo>
        <Campo rotulo="Nome fantasia">
          <input name="nome_fantasia" defaultValue={cliente?.nome_fantasia ?? ""} />
        </Campo>
        <Campo rotulo="CPF ou CNPJ" dica="Opcional. Validado pelos dígitos verificadores.">
          <input name="documento" defaultValue={cliente?.documento ? fmtDoc(cliente.documento) : ""} inputMode="numeric" />
        </Campo>
        <Campo rotulo="Segmento">
          <input name="segmento" defaultValue={cliente?.segmento ?? ""} />
        </Campo>
        <Campo rotulo="E-mail">
          <input name="email" type="email" defaultValue={cliente?.email ?? ""} />
        </Campo>
        <Campo rotulo="Telefone">
          <input name="telefone" defaultValue={cliente?.telefone ?? ""} />
        </Campo>
        <Campo rotulo="Origem do cliente">
          <select name="origem" defaultValue={cliente?.origem ?? ""}>
            <option value="">Não informada</option>
            {ORIGENS.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Cidade">
          <input name="cidade" defaultValue={cliente?.cidade ?? ""} />
        </Campo>
        <Campo rotulo="UF">
          <input name="uf" defaultValue={cliente?.uf ?? ""} maxLength={2} className="uppercase" />
        </Campo>
      </Grade>
      <Campo rotulo="Observações">
        <textarea name="observacoes" rows={3} defaultValue={cliente?.observacoes ?? ""} />
      </Campo>
      {cliente && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="ativo" defaultChecked={cliente.ativo} /> Cliente ativo
        </label>
      )}
      <div className="flex justify-end">
        <BotaoEnviar>{cliente ? "Salvar alterações" : "Cadastrar cliente"}</BotaoEnviar>
      </div>
    </form>
  );
}

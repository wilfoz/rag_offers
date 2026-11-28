import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, mensagemErro } from '../api/api.service';
import type { ConferenciaExtracao, EscopoCusto, EstudoCusto, VersaoCusto } from '../api/tipos';
import { dataHora, rotuloEscopo, rotuloReidi, tamanho } from '../formatos';
import { OportunidadeAtual } from '../layout/oportunidade-atual';
import type { OrigemDocumento } from '../origem/origem';
import { OrigemDirective } from '../origem/origem.directive';
import { linhasConferencia, notaCargaInicial, situacaoExtracao } from './conferencia';
import { escolhaInicial, montarIndicacao, type Escolha } from './indicacao';

/**
 * Tela Planilha vigente (passo 2): versões do "Calculo LT" na pasta, escolha da vigente e
 * indicação das versões com e sem REIDI. O sistema lista; quem escolhe é o orçamentista.
 * Confirmada a indicação, a planilha vigente é extraída (somente leitura) e a conferência da extração
 * mostra linhas, abas lidas, erros de fórmula, identificação, extensão e recálculo (add-cost-workbook-extraction).
 */
@Component({
  selector: 'app-planilha-vigente',
  imports: [FormsModule, RouterLink, OrigemDirective],
  templateUrl: './planilha-vigente.html',
})
export class PlanilhaVigentePage implements OnInit, OnDestroy {
  private readonly api = inject(Api);
  protected readonly op = inject(OportunidadeAtual).valor;
  protected readonly dados = signal<EstudoCusto | null>(null);
  protected readonly escopo = signal<string>('');
  protected readonly escolha = signal<Escolha>({ vigente: null, comReidi: null, semReidi: null });
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly gravando = signal(false);
  protected readonly f = { dataHora, tamanho, rotuloEscopo, rotuloReidi };
  protected readonly conferencia = signal<ConferenciaExtracao | null>(null);
  protected readonly situacao = computed(() => situacaoExtracao(this.conferencia()));
  protected readonly notaCarga = computed(() => notaCargaInicial(this.conferencia()));
  private espera: ReturnType<typeof setTimeout> | null = null;

  /** Linhas do bloco de conferência, da última extração concluída da vigente. */
  protected readonly linhas = computed(() => {
    const e = this.conferencia()?.extracao;
    if (!e?.resumo || e.situacao !== 'concluida') return [];
    const v = this.atual()?.versoes.find((x) => x.id === e.arquivo_id);
    return linhasConferencia(e.resumo, { id: e.arquivo_id, caminho: v?.caminho ?? e.arquivo_caminho ?? e.arquivo_nome },
      this.rotuloVigente(), e.concluida_em);
  });

  protected readonly atual = computed<EscopoCusto | null>(() =>
    this.dados()?.escopos.find((e) => e.escopo === this.escopo()) ?? null);

  /** A escolha difere do que está gravado. */
  protected readonly alterada = computed(() => {
    const a = this.atual();
    if (!a) return false;
    const g = escolhaInicial(a.indicacao);
    const e = this.escolha();
    return g.vigente !== e.vigente || g.comReidi !== e.comReidi || g.semReidi !== e.semReidi;
  });

  ngOnInit(): void {
    void this.carregar();
  }

  ngOnDestroy(): void {
    if (this.espera) clearTimeout(this.espera);
  }

  async carregar(escopo?: string): Promise<void> {
    const o = this.op();
    if (!o) return;
    try {
      const d = await this.api.estudoCusto(o.id);
      this.dados.set(d);
      this.selecionarEscopo(escopo ?? d.escopos[0]?.escopo ?? '');
    } catch (e) {
      this.erro.set(mensagemErro(e));
    }
  }

  selecionarEscopo(escopo: string): void {
    this.escopo.set(escopo);
    this.escolha.set(escolhaInicial(this.atual()?.indicacao ?? []));
    this.erro.set(null);
    this.aviso.set(null);
    void this.carregarConferencia();
  }

  /** Busca a conferência; enquanto a extração estiver na fila ou em execução, consulta de novo. */
  async carregarConferencia(): Promise<void> {
    const o = this.op();
    if (this.espera) { clearTimeout(this.espera); this.espera = null; }
    if (!o || !this.atual()) { this.conferencia.set(null); return; }
    const escopo = this.escopo();
    try {
      const c = await this.api.conferenciaExtracao(o.id, escopo);
      if (escopo !== this.escopo()) return;
      this.conferencia.set(c);
      if (situacaoExtracao(c).emAndamento) this.espera = setTimeout(() => void this.carregarConferencia(), 2000);
    } catch (e) {
      this.erro.set(mensagemErro(e));
    }
  }

  /** Põe na fila a extração da vigente gravada. */
  async extrair(forcar = false): Promise<void> {
    const o = this.op();
    if (!o) return;
    try {
      await this.api.extrair(o.id, this.escopo(), forcar);
      await this.carregarConferencia();
    } catch (e) {
      this.erro.set(mensagemErro(e));
    }
  }

  private rotuloVigente(): string {
    const v = this.atual()?.indicacao.find((i) => i.papel === 'vigente');
    return v ? `Vigente, ${rotuloReidi(v.reidi)}` : 'Vigente';
  }

  mudar(campo: keyof Escolha, valor: string | null): void {
    this.escolha.update((e) => ({ ...e, [campo]: valor || null }));
    this.aviso.set(null);
  }

  async confirmar(): Promise<void> {
    const o = this.op();
    if (!o) return;
    const r = montarIndicacao(this.escopo(), this.escolha());
    if ('erro' in r) { this.erro.set(r.erro); return; }
    this.gravando.set(true);
    this.erro.set(null);
    try {
      const d = await this.api.indicarVigente(o.id, r.indicacao);
      this.dados.set(d);
      this.selecionarEscopo(this.escopo());
      this.aviso.set('Indicação gravada. A extração da planilha vigente foi posta na fila.');
      await this.extrair();
    } catch (e) {
      this.erro.set(mensagemErro(e));
    } finally {
      this.gravando.set(false);
    }
  }

  /** Etiqueta da versão conforme a indicação gravada. */
  etiqueta(v: VersaoCusto): string | null {
    const ind = this.atual()?.indicacao.find((i) => i.arquivoId === v.id);
    if (!ind) return null;
    return ind.papel === 'vigente' ? `Vigente · ${rotuloReidi(ind.reidi)}` : `Variante · ${rotuloReidi(ind.reidi)}`;
  }

  origem(v: VersaoCusto): OrigemDocumento {
    return {
      tipo: 'documento',
      titulo: 'Versão da planilha de custo',
      valor: v.nome,
      arquivo: { id: v.id, caminho: v.caminho },
      local: `Pasta ${v.pasta} · modificada em ${dataHora(v.modificado_em)} · ${tamanho(v.tamanho)}`,
      remessa: v.revisao ? `Revisão ${v.revisao}, lida do nome do arquivo` : 'Revisão não identificada no nome',
    };
  }
}

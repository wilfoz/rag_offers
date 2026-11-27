import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, mensagemErro } from '../api/api.service';
import type { EscopoCusto, EstudoCusto, VersaoCusto } from '../api/tipos';
import { dataHora, rotuloEscopo, rotuloReidi, tamanho } from '../formatos';
import { OportunidadeAtual } from '../layout/oportunidade-atual';
import type { OrigemDocumento } from '../origem/origem';
import { OrigemDirective } from '../origem/origem.directive';
import { escolhaInicial, montarIndicacao, type Escolha } from './indicacao';

/**
 * Tela Planilha vigente (passo 2): versões do "Calculo LT" na pasta, escolha da vigente e
 * indicação das versões com e sem REIDI. O sistema lista; quem escolhe é o orçamentista.
 * A conferência da extração chega com add-cost-workbook-extraction.
 */
@Component({
  selector: 'app-planilha-vigente',
  imports: [FormsModule, RouterLink, OrigemDirective],
  templateUrl: './planilha-vigente.html',
})
export class PlanilhaVigentePage implements OnInit {
  private readonly api = inject(Api);
  protected readonly op = inject(OportunidadeAtual).valor;
  protected readonly dados = signal<EstudoCusto | null>(null);
  protected readonly escopo = signal<string>('');
  protected readonly escolha = signal<Escolha>({ vigente: null, comReidi: null, semReidi: null });
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly gravando = signal(false);
  protected readonly f = { dataHora, tamanho, rotuloEscopo, rotuloReidi };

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
      this.aviso.set('Indicação gravada.');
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

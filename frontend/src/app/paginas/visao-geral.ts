import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api, mensagemErro } from '../api/api.service';
import type { Arquivo, Oportunidade } from '../api/tipos';
import { ROTULO_ANALISE, dataHora, numero, resumoVigente } from '../formatos';
import { OportunidadeAtual } from '../layout/oportunidade-atual';
import { CHAVE_ULTIMA_PAGINA, PAGINAS } from '../layout/paginas';

interface LinhaSecao { secao: string; total: number; novos: number; alterados: number; fora: number; nuvem: number }

/**
 * Oportunidade aberta enquanto a página do projeto não existe (app-shell, cenário "Página do projeto
 * ainda não disponível"): a oportunidade fica no cabeçalho e aqui aparece o resumo do inventário.
 */
@Component({
  selector: 'app-visao-geral',
  imports: [RouterLink],
  template: `
    @if (op(); as o) {
      <main class="pagina">
        <div class="head">
          <div>
            <div class="kicker">{{ o.codigo ?? o.pasta }} · {{ o.categoria === 'estudo_leilao' ? 'Estudo de leilão' : o.tipo ?? 'Oportunidade' }}</div>
            <h1 class="titulo">{{ o.empreendimento ?? o.pasta }}</h1>
            <p class="lead">A página do projeto ainda não está disponível nesta versão. Abaixo, o que o inventário encontrou na pasta da oportunidade.</p>
          </div>
          <div class="actions">
            <a class="btn btn-primary" [routerLink]="['planilha-vigente']"><i class="ph-duotone ph-file-xls"></i>Planilha vigente</a>
          </div>
        </div>

        <section class="sec">
          <div class="side"><h3>Inventário</h3><div>Pasta somente leitura</div></div>
          <div class="body">
            <div class="row"><div class="k">Pasta</div><div class="v">{{ o.pasta_raiz }}/{{ o.pasta }}</div></div>
            <div class="row"><div class="k">Cliente</div><div class="v">@if (o.cliente) { {{ o.cliente }} } @else { <span class="pend">Pendente · não consta no nome da pasta</span> }</div></div>
            <div class="row"><div class="k">Empreendimento</div><div class="v">@if (o.empreendimento) { {{ o.empreendimento }} } @else { <span class="pend">Pendente · não consta no nome da pasta</span> }</div></div>
            <div class="row"><div class="k">Arquivos</div><div class="v">{{ n(o.arquivos) }} · {{ n(o.fora_da_analise) }} fora da análise · {{ n(o.apenas_nuvem) }} apenas na nuvem</div></div>
            <div class="row"><div class="k">Análise</div><div class="v">{{ rotuloAnalise[o.situacao_analise] }} · {{ n(o.a_analisar) }} arquivos a analisar
              @if (o.ultima_analise) { · última em {{ dataHora(o.ultima_analise) }} }</div></div>
            <div class="row"><div class="k">Planilha vigente</div><div class="v">
              @if (vigente(o); as v) { {{ v }} } @else if (o.versoes_custo) { <span class="pend">Não indicada · {{ o.versoes_custo }} versões na pasta</span> }
              @else { <span class="pend">Sem planilha de custo na pasta</span> }</div></div>
          </div>
        </section>

        <section class="sec">
          <div class="side"><h3>Arquivos por seção</h3><div>Situação no último inventário</div></div>
          <div class="body">
            @if (erro(); as e) { <p class="erro">{{ e }}</p> }
            <table class="table">
              <thead><tr><th>Seção</th><th class="num">Arquivos</th><th class="num">Novos</th><th class="num">Alterados</th><th class="num">Fora da análise</th><th class="num">Apenas na nuvem</th></tr></thead>
              <tbody>
                @for (l of secoes(); track l.secao) {
                  <tr><td>{{ l.secao }}</td><td class="num">{{ n(l.total) }}</td><td class="num">{{ n(l.novos) }}</td><td class="num">{{ n(l.alterados) }}</td>
                    <td class="num">{{ n(l.fora) }}</td><td class="num">{{ n(l.nuvem) }}</td></tr>
                } @empty {
                  <tr><td colspan="6"><span class="pend">Nenhum arquivo inventariado.</span></td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      </main>
    }
  `,
})
export class VisaoGeral implements OnInit {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly paginas = inject(PAGINAS);
  protected readonly op = inject(OportunidadeAtual).valor;
  protected readonly arquivos = signal<Arquivo[]>([]);
  protected readonly erro = signal<string | null>(null);
  protected readonly rotuloAnalise = ROTULO_ANALISE;
  protected readonly n = numero;
  protected readonly dataHora = dataHora;
  protected readonly vigente = (o: Oportunidade) => resumoVigente(o.vigentes);

  protected readonly secoes = computed<LinhaSecao[]>(() => {
    const m = new Map<string, LinhaSecao>();
    for (const a of this.arquivos()) {
      const s = a.secao ?? '(raiz da oportunidade)';
      const l = m.get(s) ?? { secao: s, total: 0, novos: 0, alterados: 0, fora: 0, nuvem: 0 };
      l.total++;
      if (a.estado === 'novo') l.novos++;
      if (a.estado === 'alterado') l.alterados++;
      if (a.situacao === 'fora_da_analise') l.fora++;
      if (a.situacao === 'apenas_nuvem') l.nuvem++;
      m.set(s, l);
    }
    return [...m.values()];
  });

  ngOnInit(): void {
    const o = this.op();
    if (!o) return;
    // A última página aberta é lembrada entre visitas, se já estiver disponível.
    let ultima: string | null = null;
    try { ultima = localStorage.getItem(CHAVE_ULTIMA_PAGINA); } catch { /* sem armazenamento */ }
    if (ultima && this.paginas.some((p) => p.id === ultima && p.disponivel)) {
      void this.router.navigate(['/oportunidades', o.id, ultima]);
      return;
    }
    this.api.arquivos(o.id).then((a) => this.arquivos.set(a), (e) => this.erro.set(mensagemErro(e)));
  }
}

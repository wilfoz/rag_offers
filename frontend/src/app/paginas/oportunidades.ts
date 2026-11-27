import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, mensagemErro } from '../api/api.service';
import type { Oportunidade, PastaRaiz, SituacaoAnalise } from '../api/tipos';
import { ROTULO_ANALISE, data, dataHora, identificacao, numero, resumoVigente } from '../formatos';
import { OportunidadeAtual } from '../layout/oportunidade-atual';

const CLASSE_ANALISE: Record<SituacaoAnalise, string> = {
  analisada: 'tag-accent', com_alteracoes: 'tag-accent-2', em_analise: 'tag-neutral', nao_analisada: 'tag-neutral',
};

/** Tela Oportunidades (passos 1 a 3): pastas registradas, último inventário e lista das oportunidades. */
@Component({
  selector: 'app-oportunidades',
  imports: [FormsModule, RouterLink],
  templateUrl: './oportunidades.html',
})
export class OportunidadesPage implements OnInit, OnDestroy {
  private readonly api = inject(Api);
  protected readonly pastas = signal<PastaRaiz[]>([]);
  protected readonly lista = signal<Oportunidade[]>([]);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  protected readonly busca = signal('');
  protected readonly filtro = signal<SituacaoAnalise | ''>('');
  protected readonly dialogo = signal(false);
  protected readonly caminho = signal('');
  protected readonly erroRegistro = signal<string | null>(null);
  protected readonly registrando = signal(false);
  protected readonly ROTULO_ANALISE = ROTULO_ANALISE;
  protected readonly CLASSE_ANALISE = CLASSE_ANALISE;
  protected readonly situacoes = Object.keys(ROTULO_ANALISE) as SituacaoAnalise[];
  protected readonly f = { data, dataHora, numero, identificacao, resumoVigente };
  private relogio: ReturnType<typeof setTimeout> | null = null;

  protected readonly filtradas = computed(() => {
    const q = this.busca().trim().toLocaleLowerCase('pt-BR');
    const s = this.filtro();
    return this.lista().filter((o) =>
      (!s || o.situacao_analise === s) &&
      (!q || [o.codigo, o.cliente, o.empreendimento, o.pasta].some((x) => x?.toLocaleLowerCase('pt-BR').includes(q))));
  });

  protected readonly contagem = computed(() => {
    const l = this.lista();
    return { propostas: l.filter((o) => o.categoria === 'proposta').length, leiloes: l.filter((o) => o.categoria === 'estudo_leilao').length,
      fora: l.filter((o) => o.categoria === 'fora_do_padrao').length };
  });

  protected readonly emAndamento = computed(() =>
    this.pastas().some((p) => p.ultima_tarefa && (p.ultima_tarefa.situacao === 'pendente' || p.ultima_tarefa.situacao === 'em_execucao')));

  constructor() {
    inject(OportunidadeAtual).valor.set(null);
  }

  ngOnInit(): void {
    void this.carregar();
  }

  ngOnDestroy(): void {
    if (this.relogio) clearTimeout(this.relogio);
  }

  async carregar(): Promise<void> {
    try {
      const [p, o] = await Promise.all([this.api.pastas(), this.api.oportunidades()]);
      this.pastas.set(p);
      this.lista.set(o);
      this.erro.set(null);
    } catch (e) {
      this.erro.set(mensagemErro(e));
    } finally {
      this.carregando.set(false);
    }
    // Enquanto houver inventário na fila ou em execução, atualiza a tela.
    if (this.relogio) clearTimeout(this.relogio);
    if (this.emAndamento()) this.relogio = setTimeout(() => void this.carregar(), 2000);
  }

  abrirDialogo(): void {
    this.erroRegistro.set(null);
    this.caminho.set('');
    this.dialogo.set(true);
  }

  async registrar(): Promise<void> {
    this.registrando.set(true);
    this.erroRegistro.set(null);
    try {
      await this.api.registrarPasta(this.caminho());
      this.dialogo.set(false);
      await this.carregar();
    } catch (e) {
      this.erroRegistro.set(mensagemErro(e));
    } finally {
      this.registrando.set(false);
    }
  }

  async verificar(): Promise<void> {
    try {
      await Promise.all(this.pastas().map((p) => this.api.verificarAlteracoes(p.id)));
      await this.carregar();
    } catch (e) {
      this.erro.set(mensagemErro(e));
    }
  }

  ilegiveis(p: PastaRaiz): number {
    return p.ultimo_inventario?.erros.length ?? 0;
  }
}

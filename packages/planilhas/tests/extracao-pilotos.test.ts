// Valores de controle das três planilhas-piloto (docs/mapeamento-calculo-lt.md, seção 5) — tarefas 6.1 e 6.3.
// As planilhas ficam na cópia local das propostas (data/propostas, fora do git) ou na pasta de LT_PROPOSTAS;
// sem elas, os testes são pulados.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { extrairPlanilha } from '../src/extracao/extrair';
import type { ExtracaoPlanilha } from '../src/extracao/modelo';

const RAIZ = process.env.LT_PROPOSTAS ?? path.resolve(__dirname, '..', '..', '..', 'data', 'propostas', 'BRA-2026');

const PILOTOS = {
  engie: '2026-050 - LT - ENGIE - Asa Branca/2 - Estudo de Custo/2.1 - Planilha Custo/Calculo LT-ENGIE-ASA BRANCA-2026-050_R2.v04.xlsm',
  // Vigente indicada pelo orçamentista em 28/11/2026: a cópia da pasta do envio final.
  celeo: '004-2026/4 - Estudo de Custo/Lote 04/2 - Estudo de Custo/2.1 - Planilha Custo/cierre enviado a celeo 29.10.2026 FINAL/Lote 4   (V08d 29.10.2026) - 5+2 (opción final) - CIERRE.xlsm',
  axia: '004-2026/4 - Estudo de Custo/Lote 02 (AXIA)/2 - Estudo de Custo/Escala 6 x 1/Calculo LT-AXIA-LOTE-02-2026-04_R2_COM REIDI.xlsm',
} as const;

/** Seção 5 do mapeamento (valores arredondados). A extensão é a de R{n} (decisão de 28/11/2026): na Axia, R1 traz 61,6 km
 *  (Datos, 57,6 km), e o total passa de 62,5 para 66,5 km; os índices por km de RT seguem os da planilha. */
const CONTROLE = {
  engie: { linhas: 3, kv: [500], km: 349.6, torres: 720, peso: 12209, custo: 363.1e6, venda: 510.0e6, custoKm: 1.04e6, vendaKm: 1.46e6, margem: 0.196, bdi: 0.082, montagem: 5611, lancamento: 242e3 },
  celeo: { linhas: 3, kv: [525], km: 863.1, torres: 1725, peso: 31534, custo: 1966.3e6, venda: 2943.6e6, custoKm: 2.59e6, vendaKm: 3.41e6, margem: 0.168, bdi: 0.063, montagem: 5449, lancamento: 341e3 },
  axia: { linhas: 2, kv: [230, 138], km: 66.5, torres: 145, peso: 998, custo: 56.9e6, venda: 88.0e6, custoKm: 0.95e6, vendaKm: 1.41e6, margem: 0.242, bdi: 0.112, montagem: 5645, lancamento: 147e3 },
};

const caminho = (k: keyof typeof PILOTOS) => path.join(RAIZ, PILOTOS[k]);
const existe = (k: keyof typeof PILOTOS) => fs.existsSync(caminho(k));
if (!existe('engie')) console.warn(`⚠ planilhas-piloto não encontradas em ${RAIZ}: testes de controle pulados.`);

const perto = (v: unknown, alvo: number, tol: number) => { expect(typeof v).toBe('number'); expect(Math.abs((v as number) - alvo)).toBeLessThanOrEqual(tol); };
const campo = (x: ExtracaoPlanilha, aba: string, chave: string, linha: number | null = null) => x.campos.find((c) => c.aba === aba && c.chave === chave && c.linha === linha);
const soma = (x: ExtracaoPlanilha, aba: string, chave: string) => x.dadosTecnicos.filter((d) => d.aba === aba && d.chave === chave).reduce((s, d) => s + (d.valor as number), 0);

describe.each(Object.keys(PILOTOS) as (keyof typeof PILOTOS)[])('planilha-piloto %s', (k) => {
  it.skipIf(!existe(k))('confere com os valores de controle e não altera o original', () => {
    const arq = caminho(k);
    const antes = fs.statSync(arq);
    const x = extrairPlanilha(arq);
    const depois = fs.statSync(arq);
    expect([depois.size, depois.mtimeMs]).toEqual([antes.size, antes.mtimeMs]);

    const c = CONTROLE[k];
    expect(x.linhas).toHaveLength(c.linhas);
    expect([...new Set(x.linhas.map((l) => l.tensao_kv))]).toEqual(c.kv);
    const km = x.linhas.reduce((s, l) => s + (l.extensao_km ?? 0), 0);
    perto(km, c.km, 0.1);
    expect(soma(x, 'Torres', 'total')).toBe(c.torres);
    perto(soma(x, 'Torres', 'peso_total_t'), c.peso, 1);

    const total = x.itens.find((i) => i.aba === 'RT' && i.tipo === 'total')!;
    expect(total.origem).toMatchObject({ custo_neto: 'RT!D42', venda: 'RT!S42' });
    perto(total.valores.custo_neto, c.custo, 0.05e6);
    perto(total.valores.venda, c.venda, 0.05e6);
    // Custo e venda por km: RT, linha TOTAL (incl. IMPUESTOS), colunas G e H.
    perto(campo(x, 'RT', 'custo_km_total')?.valor, c.custoKm, 0.005e6);
    perto(campo(x, 'RT', 'venda_km_total')?.valor, c.vendaKm, 0.005e6);

    perto(campo(x, 'BDI', 'margem_bruta_pct')?.valor, c.margem, 0.0005);
    perto(campo(x, 'BDI', 'bdi_final_pct')?.valor, c.bdi, 0.0005);
    perto(campo(x, 'R1', 'montagem_t', 1)?.valor, c.montagem, 1);
    perto(campo(x, 'R1', 'lancamento_km', 1)?.valor, c.lancamento, 1e3);

    // As abas oficiais previstas para as linhas existentes estão todas lá.
    expect(x.abas.ausentes).toEqual([]);
    expect(x.abas.porApelido.map((a) => a.real)).toEqual(['Conductores', 'Travesias']);
    // Sem conversão para horas: o histograma está em quantidade.
    expect(new Set(x.histograma.map((h) => h.unidade))).toEqual(new Set(['quantidade']));
    expect(x.histograma.some((h) => h.aba === 'HT' && h.bloco === 'equipamentos')).toBe(true);
    // Venda por atividade (bloco normalizado de S{n}).
    const lanc = x.itens.find((i) => i.aba === 'S1' && i.nome === 'LANZAMIENTO DE CONDUCTORES')!;
    expect(lanc.valores).toMatchObject({ unidade: 'km fase' });
    expect(lanc.valores.venda).toBeGreaterThan(lanc.valores.custo_total as number);
    expect(x.equipes.length).toBeGreaterThan(100);
    // Riscos de cada linha e total de mão de obra por mês de cada H{n}.
    for (const l of x.linhas) {
      expect(x.itens.some((i) => i.tabela === 'riscos' && i.linha === l.numero)).toBe(true);
      const h = x.histograma.filter((s) => s.aba === `H${l.numero}`);
      // H{n} sem quantidades (linha 2 da Axia) não tem total; as demais têm.
      if (h.length) expect(h.some((s) => s.bloco === 'total_mao_de_obra')).toBe(true);
    }
  }, 60000);
});

describe('casos das planilhas-piloto', () => {
  it.skipIf(!existe('engie'))('Engie: CR1 "Excavaciones tipo pila" com 196 torres, meses 4 a 8; equipe 1 com 5 pessoas em 3 cargos', () => {
    const x = extrairPlanilha(caminho('engie'));
    expect(x.cronograma.find((a) => a.aba === 'CR1' && a.nome === 'Excavaciones tipo pila')).toMatchObject({ quantidade: 196, mes_inicio: 4, mes_fim: 8 });
    const e1 = x.equipes.find((e) => e.numero === 1)!;
    expect([e1.pessoas, e1.cargos]).toEqual([5, 3]);
    expect(e1.itens.some((i) => i.tipo === 'equipamento')).toBe(true);
    // Margem-alvo da aba K (resumo) e venda do contrato de BDI.
    expect(campo(x, 'K', 'margem_alvo')?.origem).toBe('K!O45');
    expect(campo(x, 'BDI', 'venda_contrato')?.valor).toBe(510000000);
  }, 60000);

  it.skipIf(!existe('axia'))('Axia: aba K com linhas deslocadas lida pelo rótulo, com a diferença registrada', () => {
    const x = extrairPlanilha(caminho('axia'));
    expect(campo(x, 'K', 'coeficiente_venda_fd')?.origem).toBe('K!O58');
    expect(x.ocorrencias).toContainEqual(expect.objectContaining({ tipo: 'posicao_divergente', aba: 'K', esperado: 'C57', encontrado: 'C58' }));
    // Extensão de R1 (61,6 km) no lugar da de Datos (57,6 km), com a divergência registrada.
    expect(x.linhas[0]).toMatchObject({ fonte_extensao: 'R1' });
    expect(x.linhas[0].extensao_datos_km).toBeCloseTo(57.583, 3);
    expect(x.linhas[0].extensao_km).toBeCloseTo(61.583, 3);
    // Pessoal indireto zerado em HT, com pessoal na aba Indirectos: provável erro da planilha.
    expect(x.ocorrencias.some((o) => o.tipo === 'aviso' && o.aba === 'HT' && /Indirectos/.test(o.detalhe))).toBe(true);
  }, 60000);
});

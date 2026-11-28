// Extração pelo mapa declarativo com planilhas sintéticas (add-cost-workbook-extraction, tarefas 2.2 a 2.4).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { abrirPastaDeTrabalho } from '../src/extracao/leitor';
import { carregarMapa, extrairPlanilha } from '../src/extracao/extrair';
import { validarMapa } from '../src/extracao/mapa';
import { datos, montarPlanilha, type AbaTeste } from './planilha-sintetica';

const RT = (venda: number | { erro: string } = 510000000): AbaTeste => ({
  C6: 'LOTE 02', D6: 'COSTO NETO', S6: 'VENTA',
  C8: 'SUMINISTROS', C9: 'TORRES', D9: 0, S9: 0, C24: 'SEÑALIZACIÓN', D24: 1816550, S24: 2611919,
  C27: 'SUBTOTAL SUMINISTROS', D27: 1834275, S27: 2641878,
  C28: 'SERVICIOS', C29: 'INGENIERIA', D29: 2662635, S29: 3753797,
  C36: 'SUBTOTAL SERVICIOS', D36: 361267080, S36: 507358122,
  C42: 'TOTAL EPC', D42: 363101355, S42: venda,
  C47: 'Longitud de la Líneas', D47: 349.6236,
});

const K = (deslocar = 0): AbaTeste => {
  const r = (n: number) => n + deslocar;
  return {
    E4: 1, F4: 2, G4: 3, H4: 4, O4: 'RESUMEN',
    [`C${r(38)}`]: 'CONTINGENCIAS', [`E${r(38)}`]: 0.03, [`F${r(38)}`]: 0.03, [`G${r(38)}`]: 0.04, [`H${r(38)}`]: 0.9, [`O${r(38)}`]: 0.0332,
    [`C${r(45)}`]: 'MARGEN ESPAÑA', [`E${r(45)}`]: 0.15, [`O${r(45)}`]: 0.1432,
    [`C${r(57)}`]: 'Coeficiente venta F.D.', [`E${r(57)}`]: 1.3405, [`O${r(57)}`]: 1.404,
  };
};

const BDI: AbaTeste = { B2: 'Venta contrato', F2: 510000000, B19: 'Margen y beneficio bruto proyecto', E19: 0.1959, F19: 99884570, A37: 'CONSOLIDADO', B33: 'Beneficio antes de impuestos (BAI)', F33: -19890000, B38: 'Beneficio antes de impuestos (BAI)', F38: 65969570, B40: 'BDI Final', E40: 0.0819, F40: 41749816 };

function planilhaBase(extra: Record<string, AbaTeste> = {}, op: { venda?: number | { erro: string }; deslocarK?: number } = {}) {
  return montarPlanilha({
    'Info&Cond': { E6: 'NOMBRE DEL LEILÃO :', U6: 'LEILAO-004-2025', E10: 'CLIENTE :', U10: 'CELEO' },
    Datos: datos([[1, 500, 'Medeiros Neto II – João Neiva 2', 101.4356], [2, 500, 'Trecho 2', 172.7696], [3, 500, 'João Neiva 2 – Viana 2', 75.4184]]),
    RT: RT(op.venda), BDI, K: K(op.deslocarK),
    R1: { C48: 'Longitud de la Línea', D48: 101.4356 },
    R2: { C48: 'Longitud de la Línea', D48: 180.2 },
    R3: { C48: 'Longitud de la Línea', D48: 75.4184 },
    CR1: {}, CR2: {}, CR3: {}, CR4: { C10: 'Atividade de uma linha que não existe' },
    Conductores: { B4: 'LINEA', C4: 'NOMBRE', E4: 'AAAC 829 Liga 1120', B7: 1, C7: 'LT 1', E7: 2155, B8: 2, E8: 3670, B9: 3, E9: 0 },
    ...extra,
  });
}

describe('mapa de extração', () => {
  it('o mapa versionado é válido e cobre as abas oficiais, as de resumo e as de engenharia', () => {
    const m = carregarMapa();
    expect(validarMapa(m)).toEqual([]);
    const abas = m.abas.map((a) => a.aba);
    for (const a of ['Info&Cond', 'Datos', 'RT', 'R{n}', 'S{n}', 'CR{n}', 'HT', 'H{n}', 'DT', 'D{n}', 'BDI', 'K', 'DesEquipos',
      'Condutores', 'CG', 'Torres', 'Cadenas', 'Suelos', 'Fundaciones', 'Accesos', 'Limpieza', 'Travessias', 'Canteiros', 'Precip']) expect(abas).toContain(a);
    expect(m.abas.find((a) => a.aba === 'Condutores')!.apelidos).toContain('Conductores');
    expect(m.abas.find((a) => a.aba === 'DesEquipos')!.leitura).toBe('fluxo');
  });

  it('acusa coluna e endereço inválidos', () => {
    const m = carregarMapa();
    const ruim = { ...m, abas: [{ ...m.abas[0], campos: [{ chave: 'x', rotulo: 'X', coluna: 'e1', endereco: 'Z' }] }] };
    expect(validarMapa(ruim as never).join(' ')).toMatch(/coluna inválida.*endereço inválido/);
  });
});

describe('leitor', () => {
  it('distingue erro de fórmula de texto e lê o modo de cálculo', () => {
    const wb = abrirPastaDeTrabalho(montarPlanilha({ A: { A1: { erro: '#REF!' }, A2: '#REF!', A3: 7 } }, { calcMode: 'manual' }));
    const a = wb.ler({ A: { linhas: 10, colunas: 5 } }).A;
    expect(a.celula(1, 1)).toMatchObject({ v: '#REF!', erro: '#REF!' });
    expect(a.numero(1, 1)).toBeNull();
    expect(a.celula(3, 1)?.erro).toBeUndefined();
    expect(wb.modoCalculo).toBe('manual');
  });

  it('lê uma aba por fluxo, linha a linha, e para quando pedido', () => {
    const cel: AbaTeste = {};
    for (let r = 1; r <= 5000; r++) { cel[`A${r}`] = r; cel[`B${r}`] = `linha ${r}`; }
    const wb = abrirPastaDeTrabalho(montarPlanilha({ Grande: cel }));
    let n = 0; let soma = 0;
    expect(wb.lerEmFluxo('Grande', 5, (r, cs) => { n++; soma += cs.length; void r; })).toBe(true);
    expect([n, soma]).toEqual([5000, 10000]);
    let ultima = 0;
    wb.lerEmFluxo('Grande', 5, (r) => { ultima = r; return r < 100; });
    expect(ultima).toBe(100);
    expect(wb.lerEmFluxo('Inexistente', 5, () => undefined)).toBe(false);
  });

  it('abre o arquivo só para leitura: tamanho e data de modificação não mudam', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'extracao-'));
    const arq = path.join(dir, 'Calculo LT-teste.xlsm');
    fs.writeFileSync(arq, planilhaBase());
    const antes = fs.statSync(arq);
    extrairPlanilha(arq);
    const depois = fs.statSync(arq);
    expect([depois.size, depois.mtimeMs]).toEqual([antes.size, antes.mtimeMs]);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('extração', () => {
  it('registra as linhas de Datos e associa as séries; abas de séries sem linha não são lidas', () => {
    const x = extrairPlanilha(planilhaBase());
    expect(x.linhas.map((l) => [l.numero, l.extensao_datos_km])).toEqual([[1, 101.4356], [2, 172.7696], [3, 75.4184]]);
    expect(x.linhas[2].abas).toMatchObject({ CR: 'CR3', R: 'R3' });
    expect(x.linhas[0].origem.extensao_datos_km).toBe('Datos!I6');
    expect(x.abas.previstas).not.toContain('CR4');
    expect(x.cronograma.some((a) => a.aba === 'CR4')).toBe(false);
  });

  it('grava a extensão de R{n} (fonte oficial) e registra a divergência com Datos', () => {
    const x = extrairPlanilha(planilhaBase());
    const o = x.ocorrencias.filter((o) => o.tipo === 'extensao_divergente');
    expect(o).toHaveLength(1);
    expect(o[0]).toMatchObject({ aba: 'R2', celula: 'D48' });
    expect(o[0].detalhe).toMatch(/usada a de R2/);
    expect(x.linhas[1]).toMatchObject({ extensao_km: 180.2, extensao_datos_km: 172.7696, fonte_extensao: 'R2' });
    expect(x.linhas[1].origem.extensao_km).toBe('R2!D48');
  });

  it('sem extensão em R{n}, usa a de Datos e avisa', () => {
    const x = extrairPlanilha(planilhaBase({ R3: { C48: 'Longitud de la Línea' } }));
    expect(x.linhas[2]).toMatchObject({ extensao_km: 75.4184, fonte_extensao: 'Datos' });
    expect(x.ocorrencias).toContainEqual(expect.objectContaining({ tipo: 'aviso', aba: 'R3' }));
  });

  it('lê os riscos de Risk{n} por categoria, com classe, ponderação e extra custo', () => {
    const risk: AbaTeste = {
      J5: 'COSTE:', L5: 100041197, D7: 'Situación en propuesta', E7: 'Riesgos perceptibles', H7: 'Riesgo', J7: 'Impacto ponderado', L7: 'Extra coste',
      J9: 0.03, L9: 1856647, B10: 'FUNDIARIO', C11: 'Coste de las desapropiaciones', D11: 'La responsabilidad es de ELECNOR.', G11: 0, H11: 'Ninguno', J11: 0,
      B30: 'SERVICIOS', C32: 'Caminos de acceso', D32: 'Empeoramiento de caminos', E32: 'Incremento del 15%', G32: 0.0041, H32: 'Alto', I32: 0.75, J32: 545373, L32: 409029, M32: 0.0041,
      N40: 'Torre tipo 500 kV AT (SBAT)', Q40: 0,
    };
    const x = extrairPlanilha(planilhaBase({ Risk1: risk }));
    const r = x.itens.filter((i) => i.tabela === 'riscos');
    expect(r.map((i) => [i.secao, i.nome])).toEqual([['FUNDIARIO', 'Coste de las desapropiaciones'], ['SERVICIOS', 'Caminos de acceso']]);
    expect(r[1]).toMatchObject({ categoria: 'riscos', linha: 1, valores: { classe: 'Alto', ponderacao: 0.75, extra_custo: 409029 } });
    expect(r[1].origem.extra_custo).toBe('Risk1!L32');
    expect(x.campos.find((c) => c.aba === 'Risk1' && c.chave === 'extra_custo_total')).toMatchObject({ valor: 1856647, origem: 'Risk1!L9' });
  });

  it('lê custo e venda por grupo, subtotais e total de RT, com a célula de origem', () => {
    const x = extrairPlanilha(planilhaBase());
    const rt = x.itens.filter((i) => i.aba === 'RT');
    const total = rt.find((i) => i.tipo === 'total')!;
    expect(total.valores).toMatchObject({ custo_neto: 363101355, venda: 510000000 });
    expect(total.origem.venda).toBe('RT!S42');
    expect(rt.find((i) => i.nome === 'SEÑALIZACIÓN')).toMatchObject({ secao: 'SUMINISTROS', tipo: 'item' });
    expect(rt.find((i) => i.nome === 'SUBTOTAL SERVICIOS')).toMatchObject({ secao: 'SERVICIOS', tipo: 'subtotal' });
  });

  it('grava erro de fórmula como indisponível, com o tipo do erro, e nunca como zero', () => {
    const x = extrairPlanilha(planilhaBase({}, { venda: { erro: '#REF!' } }));
    const total = x.itens.find((i) => i.aba === 'RT' && i.tipo === 'total')!;
    expect(total.valores.venda).toBeNull();
    expect(total.erros).toEqual({ venda: '#REF!' });
    expect(x.ocorrencias).toContainEqual(expect.objectContaining({ tipo: 'erro_formula', aba: 'RT', celula: 'S42', encontrado: '#REF!' }));
  });

  it('lê a aba K pela posição do rótulo quando as linhas estão deslocadas e registra a diferença', () => {
    const x = extrairPlanilha(planilhaBase({}, { deslocarK: 1 }));
    const cf = x.campos.filter((c) => c.aba === 'K' && c.chave === 'coeficiente_venda_fd');
    expect(cf.find((c) => c.linha === null)).toMatchObject({ valor: 1.404, origem: 'K!O58' });
    expect(cf.find((c) => c.linha === 1)).toMatchObject({ valor: 1.3405 });
    // A coluna da linha 4 (sem linha em Datos) não é registrada.
    expect(x.campos.some((c) => c.aba === 'K' && c.linha === 4)).toBe(false);
    expect(x.ocorrencias).toContainEqual(expect.objectContaining({ tipo: 'posicao_divergente', aba: 'K', esperado: 'C57', encontrado: 'C58' }));
  });

  it('lê o BAI consolidado (abaixo de CONSOLIDADO), e não o da Espanha', () => {
    const x = extrairPlanilha(planilhaBase());
    expect(x.campos.find((c) => c.aba === 'BDI' && c.chave === 'bai')).toMatchObject({ valor: 65969570, origem: 'BDI!F38' });
    expect(x.campos.find((c) => c.aba === 'BDI' && c.chave === 'margem_bruta_pct')?.valor).toBe(0.1959);
  });

  it('reconhece a aba pelo apelido configurado (Conductores para Condutores)', () => {
    const x = extrairPlanilha(planilhaBase());
    expect(x.abas.porApelido).toContainEqual({ oficial: 'Condutores', real: 'Conductores' });
    const d = x.dadosTecnicos.find((d) => d.aba === 'Condutores' && d.linha === 2 && d.chave === 'toneladas|AAAC 829 Liga 1120');
    expect(d).toMatchObject({ valor: 3670, origem: 'Conductores!E8', unidade: 't' });
  });

  it('registra a aba ausente e segue com as demais', () => {
    const x = extrairPlanilha(planilhaBase());
    expect(x.abas.ausentes).toEqual(expect.arrayContaining(['HT', 'DT', 'Torres', 'S1']));
    expect(x.ocorrencias.filter((o) => o.tipo === 'aba_ausente').length).toBe(x.abas.ausentes.length);
    expect(x.itens.some((i) => i.aba === 'RT')).toBe(true);
  });

  it('acusa cliente divergente entre Info&Cond e a pasta e mantém a identificação da pasta', () => {
    const x = extrairPlanilha(planilhaBase(), { pasta: { cliente: 'ENGIE', codigo: '2026-050', categoria: 'proposta' } });
    expect(x.ocorrencias).toContainEqual(expect.objectContaining({ tipo: 'identificacao_divergente', aba: 'Info&Cond', esperado: 'ENGIE', encontrado: 'CELEO' }));
    const y = extrairPlanilha(planilhaBase(), { pasta: { cliente: 'Celeo', codigo: '2026-050', categoria: 'proposta' } });
    expect(y.ocorrencias.some((o) => o.tipo === 'identificacao_divergente')).toBe(false);
  });

  it('lê o cronograma: atividade com equipe tem meses; sem equipe, não', () => {
    const cr: AbaTeste = {
      K2: 'Escala :', L2: 'Mes', M2: 22, C4: 'L.T. 500 kV teste',
      B10: 'OBRAS CIVILES', C11: 'FUNDACIONES', C12: 'Fundaciones tipo pila',
      C13: 'Excavaciones tipo pila', G13: 'torre', J13: 196, N13: 'BRL/torre',
      A14: 5, C14: 'Equipo de pilas 1', A15: 7, F15: 4, G15: 8, L15: 5, A16: 9, C16: 'Equipo de pilas 2', F17: 5, G17: 7, L17: 3,
      C20: 'Concretado', G20: 'torre', J20: 10, N20: 'BRL/torre', A21: 3, C21: 'Equipo sin plazo',
    };
    const x = extrairPlanilha(planilhaBase({ CR1: cr }));
    const [a, b] = x.cronograma.filter((c) => c.aba === 'CR1');
    expect(a).toMatchObject({ secao: 'OBRAS CIVILES', grupo: 'FUNDACIONES', subgrupo: 'Fundaciones tipo pila', quantidade: 196, equipes: 2, mes_inicio: 4, mes_fim: 8 });
    expect(a.origem).toMatchObject({ quantidade: 'CR1!J13', mes_inicio: 'CR1!F15', mes_fim: 'CR1!G15' });
    expect(b).toMatchObject({ nome: 'Concretado', equipes: 0, mes_inicio: null, mes_fim: null });
    expect(x.campos.find((c) => c.aba === 'CR1' && c.chave === 'escala')?.valor).toBe('Mes');
  });

  it('lê o histograma em quantidade, com o mês identificado pela data da planilha', () => {
    const ht: AbaTeste = {
      D3: 1, E3: 2, F3: 3, D4: 46173, E4: 46203, F4: 46233, D5: 'M1', E5: 'M2', F5: 'M3',
      B6: 'HISTOGRAMA PERSONAL DIRECTO POR FUNCION', A7: 1, B7: 276, C7: 'TOPOGRAFO DE OBRAS III', D7: 0, E7: 5, F7: 15,
      A8: 2, C8: 'SEM USO', D8: 0, E8: 0, F8: 0,
      B20: 'HISTOGRAMA EQUIPOS POR TIPO DE EQUIPO', A21: 1, B21: 66, C21: 'CAMINHONETE', D21: 2, E21: { erro: '#N/A' }, F21: 1,
    };
    const x = extrairPlanilha(planilhaBase({ HT: ht }));
    const [f, e, t] = x.histograma;
    expect(x.histograma).toHaveLength(3);
    expect(f).toMatchObject({ bloco: 'pessoal_direto', codigo: '276', unidade: 'quantidade', origem: 'HT!D7:F7' });
    expect(f.meses.map((m) => [m.numero, m.data, m.valor])).toEqual([[1, '2026-05-31', 0], [2, '2026-06-30', 5], [3, '2026-07-30', 15]]);
    expect(e.meses[1]).toMatchObject({ valor: null, erro: '#N/A' });
    // Sem o bloco de mão de obra por atividade, o total soma o pessoal direto e o indireto.
    expect(t).toMatchObject({ bloco: 'total_mao_de_obra', origem: 'HT!D7:F7' });
    expect(t.meses.map((m) => m.valor)).toEqual([0, 5, 15]);
  });

  it('soma a mão de obra por atividade de H{n} em total por mês e avisa bloco vazio e pessoal indireto zerado', () => {
    const h = (indireto: number): AbaTeste => ({
      D3: 1, E3: 2, D4: 46173, E4: 46203,
      B6: 'HISTOGRAMA PERSONAL DIRECTO POR FUNCION', C7: 'TOPOGRAFO', D7: 2, E7: 3,
      B10: 'HISTOGRAMA PERSONAL INDIRECTO POR FUNCION', C11: 'GERENTE DE OBRAS', D11: indireto, E11: indireto,
      B20: 'HISTOGRAMA MANO DE OBRA POR ACTIVIDAD', C21: 'INDIRECTOS', D21: indireto, E21: indireto, C22: 'OBRAS CIVILES', D22: 10, E22: 40,
    });
    const indiretos: AbaTeste = { F7: 'Cargo', G7: 'Qtd', F11: 'GERENTE DE CONTRATOS', G11: 1, F13: 'GERENTE DE OBRAS II', G13: 1 };
    const x = extrairPlanilha(planilhaBase({ HT: h(0), H1: h(1), Indirectos: indiretos }));
    const total = (aba: string) => x.histograma.find((s) => s.aba === aba && s.bloco === 'total_mao_de_obra')!;
    expect(total('H1').meses.map((m) => m.valor)).toEqual([11, 41]);
    expect(total('H1').origem).toBe('H1!D21:E22');
    expect(total('HT').meses.map((m) => m.valor)).toEqual([10, 40]);
    const avisos = x.ocorrencias.filter((o) => o.tipo === 'aviso').map((o) => `${o.aba}: ${o.detalhe}`);
    expect(avisos).toContain('HT: Bloco "HISTOGRAMA PERSONAL INDIRECTO" sem quantidades em nenhum mês');
    expect(avisos.some((a) => /^HT: Pessoal indireto sem quantidades em HT, mas a aba Indirectos tem cargos com quantidade \(soma de Indirectos!G8:G13: 2\)/.test(a))).toBe(true);
    expect(avisos.some((a) => a.startsWith('H1: Pessoal indireto'))).toBe(false);
  });

  it('lê a composição das equipes por fluxo', () => {
    const de: AbaTeste = {
      B4: 'id', C4: 1, B5: 'Descripción', D5: 'Equipo de conferencia de perfil', B7: 'Mano de obra',
      C9: 'id', D9: 'cargo', L9: 'qtd',
      C10: 276, D10: 'TOPOGRAFO DE OBRAS III', L10: 1, M10: 1062, O10: 1062,
      C11: 36, D11: 'AUXILIAR DE TOPOGRAFIA', L11: 1, M11: 355.51,
      C12: 4, D12: 'AJUDANTE GERAL', L12: 3, M12: 228.33, O12: { erro: '#REF!' },
      L20: 5, B22: 'Equipo y herramienta', C24: 'id', C25: 66, D25: 'CAMINHONETE', L25: 1, M25: 431.8,
      B38: 'Costes fijos', C41: 2, D41: 'E.P.I.', N41: 'EPI', R41: 380, T41: 5, U41: 1900,
      B55: 'id', C55: 2, B56: 'Descripción', D56: 'Equipo de accesos', B58: 'Mano de obra', C61: 91, D61: 'ENCARREGADO', L61: 2,
    };
    const x = extrairPlanilha(planilhaBase({ DesEquipos: de }));
    expect(x.equipes.map((e) => [e.numero, e.pessoas, e.cargos, e.itens.length])).toEqual([[1, 5, 3, 5], [2, 2, 1, 1]]);
    const e1 = x.equipes[0];
    expect(e1.descricao).toBe('Equipo de conferencia de perfil');
    expect(e1.itens.find((i) => i.tipo === 'equipamento')).toMatchObject({ nome: 'CAMINHONETE', quantidade: 1, valores: { aluguel_dia: 431.8 } });
    expect(e1.itens.find((i) => i.tipo === 'custo_fixo')).toMatchObject({ valores: { tipo: 'EPI', mobilizacao_total: 1900 } });
    expect(e1.itens[2]).toMatchObject({ erros: { salario_total_dia: '#REF!' }, valores: { salario_total_dia: null } });
    expect(x.ocorrencias).toContainEqual(expect.objectContaining({ tipo: 'erro_formula', aba: 'DesEquipos', celula: 'O12' }));
  });
});

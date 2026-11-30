/** Erros das camadas de domínio e aplicação; a apresentação os converte em respostas HTTP. */
export class NotFoundError extends Error {
  constructor(message: string) { super(message); this.name = 'NotFoundError'; }
}

export class InvalidInputError extends Error {
  constructor(message: string) { super(message); this.name = 'InvalidInputError'; }
}

/** A operação não pode ser feita no estado atual (por exemplo, índice de busca em reindexação). */
export class ConflictError extends Error {
  constructor(message: string) { super(message); this.name = 'ConflictError'; }
}

/** Serviço externo necessário sem configuração ou fora do ar (por exemplo, provedor de modelos sem credencial). */
export class UnavailableError extends Error {
  constructor(message: string) { super(message); this.name = 'UnavailableError'; }
}

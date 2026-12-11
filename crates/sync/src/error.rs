//! Os erros do crate sync: tipados e estáveis, sem segredo na mensagem (o texto
//! pt-BR para o usuário é da camada de cima).
use thiserror::Error;

#[derive(Debug, Error, Clone, PartialEq, Eq)]
pub enum SyncError {
    /// Lote que não abre: base64 inválido, curto demais ou chave/AAD errada.
    #[error("o lote de sync não pôde ser decifrado")]
    Decrypt,
    /// Lote com formato que o `isWireRecord` do TypeScript recusaria.
    #[error("lote de sync inválido")]
    InvalidBatch,
    /// Lote de uma versão de protocolo que este código não conhece.
    #[error("versão de lote de sync não suportada: {0}")]
    UnsupportedBatchVersion(String),
    /// Não foi possível montar o lote para envio (nunca se envia um lote vazio no lugar).
    #[error("não foi possível montar o lote de sync")]
    EncodeBatch,
    /// O sistema não entregou bytes aleatórios (nunca se segue com um buffer zerado).
    #[error("não foi possível obter bytes aleatórios do sistema")]
    Random,
}

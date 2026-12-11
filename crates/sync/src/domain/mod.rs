//! As regras do sync, puras: recebem dados (e `now`, quando precisam de relógio) e
//! devolvem resultado. Nenhum módulo daqui usa porta, adapter ou I/O (o `archcheck`
//! prova). Um subassunto por módulo.
pub(crate) mod codigos;
pub(crate) mod conflito;
pub(crate) mod cripto;
pub(crate) mod lote;
pub(crate) mod registros;
pub(crate) mod versoes;

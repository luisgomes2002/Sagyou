//! A API fluente das regras, no estilo do ArchUnit:
//!
//! ```text
//! modulos().que().estao_em("*::domain::**").nao_devem().usar(&["*::adapters::**"])
//!     .nomeada("dominio-puro").porque("o domínio é regra pura, sem efeito")
//! ```
//!
//! Padrões de caminho: `*` casa um segmento, `**` casa zero ou mais (ver `modelo::casa`).
use std::fmt;

use crate::modelo::{Workspace, casa};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Violacao {
    pub regra: String,
    pub onde: String,
    pub detalhe: String,
    pub porque: String,
}

impl fmt::Display for Violacao {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "[{}] {}: {} — {}",
            self.regra, self.onde, self.detalhe, self.porque
        )
    }
}

#[derive(Debug, Clone)]
enum FiltroCrate {
    Todos,
    Nomes(Vec<String>),
    ExcetoNomes(Vec<String>),
}

#[derive(Debug, Clone)]
enum FiltroModulo {
    Todos,
    EmPadrao(String),
    ForaDe(Vec<String>),
    EmLista(Vec<String>),
}

#[derive(Debug, Clone)]
enum Proibicao {
    DependerDe(Vec<String>),
    Usar(Vec<String>),
    ChamarMacros(Vec<String>),
    UsarTipos(Vec<String>),
}

#[derive(Debug, Clone)]
enum Alvo {
    Crates(FiltroCrate),
    Modulos(FiltroModulo),
}

#[derive(Debug, Clone)]
struct Excecao {
    onde: String,
    motivo: String,
    remover_em: String,
}

/// Uma regra pronta para verificar.
#[derive(Debug, Clone)]
pub struct Regra {
    nome: String,
    porque: String,
    alvo: Alvo,
    proibicao: Proibicao,
    excecoes: Vec<Excecao>,
}

fn textos(lista: &[&str]) -> Vec<String> {
    lista.iter().map(|s| (*s).to_string()).collect()
}

// ── Crates ────────────────────────────────────────────────────────────────────

pub struct Crates {
    filtro: FiltroCrate,
}

pub fn crates() -> Crates {
    Crates {
        filtro: FiltroCrate::Todos,
    }
}

impl Crates {
    pub fn que(self) -> Self {
        self
    }
    pub fn se_chamam(self, nomes: &[&str]) -> Self {
        Crates {
            filtro: FiltroCrate::Nomes(textos(nomes)),
        }
    }
    pub fn nao_se_chamam(self, nomes: &[&str]) -> Self {
        Crates {
            filtro: FiltroCrate::ExcetoNomes(textos(nomes)),
        }
    }
    pub fn nao_devem(self) -> CratesNaoDevem {
        CratesNaoDevem {
            filtro: self.filtro,
        }
    }
}

pub struct CratesNaoDevem {
    filtro: FiltroCrate,
}

impl CratesNaoDevem {
    pub fn depender_de(self, nomes: &[&str]) -> Regra {
        Regra::nova(
            Alvo::Crates(self.filtro),
            Proibicao::DependerDe(textos(nomes)),
        )
    }
}

// ── Módulos ───────────────────────────────────────────────────────────────────

pub struct Modulos {
    filtro: FiltroModulo,
}

pub fn modulos() -> Modulos {
    Modulos {
        filtro: FiltroModulo::Todos,
    }
}

impl Modulos {
    pub fn que(self) -> Self {
        self
    }
    pub fn estao_em(self, padrao: &str) -> Self {
        Modulos {
            filtro: FiltroModulo::EmPadrao(padrao.to_string()),
        }
    }
    pub fn nao_estao_em(self, padroes: &[&str]) -> Self {
        Modulos {
            filtro: FiltroModulo::ForaDe(textos(padroes)),
        }
    }
    /// Uma lista explícita de módulos (ou padrões); vazia = nenhum módulo.
    pub fn estao_em_lista(self, padroes: &[&str]) -> Self {
        Modulos {
            filtro: FiltroModulo::EmLista(textos(padroes)),
        }
    }
    pub fn nao_devem(self) -> ModulosNaoDevem {
        ModulosNaoDevem {
            filtro: self.filtro,
        }
    }
}

pub struct ModulosNaoDevem {
    filtro: FiltroModulo,
}

impl ModulosNaoDevem {
    pub fn usar(self, padroes: &[&str]) -> Regra {
        Regra::nova(Alvo::Modulos(self.filtro), Proibicao::Usar(textos(padroes)))
    }
    pub fn chamar_macros(self, nomes: &[&str]) -> Regra {
        Regra::nova(
            Alvo::Modulos(self.filtro),
            Proibicao::ChamarMacros(textos(nomes)),
        )
    }
    pub fn usar_tipos(self, nomes: &[&str]) -> Regra {
        Regra::nova(
            Alvo::Modulos(self.filtro),
            Proibicao::UsarTipos(textos(nomes)),
        )
    }
}

// ── Regra ─────────────────────────────────────────────────────────────────────

impl Regra {
    fn nova(alvo: Alvo, proibicao: Proibicao) -> Regra {
        Regra {
            nome: String::new(),
            porque: String::new(),
            alvo,
            proibicao,
            excecoes: Vec::new(),
        }
    }

    /// O identificador curto que aparece na violação e que os testes conferem.
    pub fn nomeada(mut self, nome: &str) -> Regra {
        self.nome = nome.to_string();
        self
    }

    /// A frase que explica a regra, mostrada em cada violação.
    pub fn porque(mut self, motivo: &str) -> Regra {
        self.porque = motivo.to_string();
        self
    }

    /// Libera um crate ou módulo (padrão). Motivo e prazo são obrigatórios: uma
    /// exceção sem os dois é ela mesma uma violação.
    pub fn exceto(mut self, onde: &str, motivo: &str, remover_em: &str) -> Regra {
        self.excecoes.push(Excecao {
            onde: onde.to_string(),
            motivo: motivo.to_string(),
            remover_em: remover_em.to_string(),
        });
        self
    }

    pub fn nome(&self) -> &str {
        &self.nome
    }

    pub fn verificar(&self, ws: &Workspace) -> Vec<Violacao> {
        let mut saida = Vec::new();
        for ex in &self.excecoes {
            if ex.motivo.trim().is_empty() || ex.remover_em.trim().is_empty() {
                saida.push(self.violacao(&ex.onde, "exceção sem motivo ou prazo".to_string()));
            }
        }
        let liberado = |onde: &str| self.excecoes.iter().any(|ex| casa(&ex.onde, onde));

        match &self.alvo {
            Alvo::Crates(filtro) => {
                for c in &ws.crates {
                    if !crate_selecionado(filtro, &c.nome) || liberado(&c.nome) {
                        continue;
                    }
                    if let Proibicao::DependerDe(proibidos) = &self.proibicao {
                        for dep in &c.deps {
                            if proibidos.iter().any(|p| casa(p, dep)) {
                                saida.push(self.violacao(&c.nome, format!("depende de `{dep}`")));
                            }
                        }
                    }
                }
            }
            Alvo::Modulos(filtro) => {
                for c in &ws.crates {
                    for m in &c.modulos {
                        if !modulo_selecionado(filtro, &m.caminho) || liberado(&m.caminho) {
                            continue;
                        }
                        let (lista, proibidos, tipo) = match &self.proibicao {
                            Proibicao::Usar(p) => (&m.usa, p, "usa"),
                            Proibicao::ChamarMacros(p) => (&m.macros, p, "chama a macro"),
                            Proibicao::UsarTipos(p) => (&m.tipos, p, "usa o tipo"),
                            Proibicao::DependerDe(_) => continue,
                        };
                        for item in lista {
                            if proibidos.iter().any(|p| casa(p, item)) {
                                saida.push(self.violacao(&m.caminho, format!("{tipo} `{item}`")));
                            }
                        }
                    }
                }
            }
        }
        saida
    }

    fn violacao(&self, onde: &str, detalhe: String) -> Violacao {
        Violacao {
            regra: self.nome.clone(),
            onde: onde.to_string(),
            detalhe,
            porque: self.porque.clone(),
        }
    }
}

fn crate_selecionado(filtro: &FiltroCrate, nome: &str) -> bool {
    match filtro {
        FiltroCrate::Todos => true,
        FiltroCrate::Nomes(n) => n.iter().any(|x| x == nome),
        FiltroCrate::ExcetoNomes(n) => !n.iter().any(|x| x == nome),
    }
}

fn modulo_selecionado(filtro: &FiltroModulo, caminho: &str) -> bool {
    match filtro {
        FiltroModulo::Todos => true,
        FiltroModulo::EmPadrao(p) => casa(p, caminho),
        FiltroModulo::ForaDe(ps) => !ps.iter().any(|p| casa(p, caminho)),
        FiltroModulo::EmLista(ps) => ps.iter().any(|p| casa(p, caminho)),
    }
}

/// Verifica todas as regras e junta as violações.
pub fn verificar_todas(regras: &[Regra], ws: &Workspace) -> Vec<Violacao> {
    regras.iter().flat_map(|r| r.verificar(ws)).collect()
}

//! O modelo do workspace que as regras consultam: crates com suas dependências
//! declaradas (lidas dos `Cargo.toml`) e módulos com o que cada um usa (lido do
//! código pelo `syn`, não por busca de texto). Blocos `#[cfg(test)]` e a pasta
//! `tests/` ficam fora: teste pode usar o que quiser.
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::fmt;
use std::fs;
use std::path::{Path, PathBuf};

use syn::visit::Visit;

#[derive(Debug, Clone)]
pub struct Workspace {
    pub crates: Vec<Crate>,
}

#[derive(Debug, Clone)]
pub struct Crate {
    /// Nome curto: a pasta em `crates/` (`core`, `sync`…).
    pub nome: String,
    /// Nome do pacote no `Cargo.toml` (`sagyou-core`…).
    pub pacote: String,
    /// Dependências normais e de build: crates do workspace pelo nome curto, os
    /// de fora pelo nome do pacote.
    pub deps: Vec<String>,
    pub modulos: Vec<Modulo>,
}

#[derive(Debug, Clone)]
pub struct Modulo {
    /// Caminho completo, começando pelo nome curto do crate (`sync::domain::conflito`).
    pub caminho: String,
    pub arquivo: PathBuf,
    /// Caminhos que o módulo usa (`use` e caminhos qualificados), já resolvidos:
    /// `crate::`, `self::`, `super::` e o nome do crate do workspace viram caminho completo.
    pub usa: Vec<String>,
    /// Macros chamadas (último segmento: `println`, `dbg`…).
    pub macros: Vec<String>,
    /// Nomes de tipo citados (último segmento: `f64`, `String`…).
    pub tipos: Vec<String>,
}

#[derive(Debug)]
pub enum ErroArch {
    Ler(PathBuf, std::io::Error),
    Toml(PathBuf, String),
    Rust(PathBuf, String),
}

impl fmt::Display for ErroArch {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ErroArch::Ler(p, e) => write!(f, "não consegui ler {}: {e}", p.display()),
            ErroArch::Toml(p, e) => write!(f, "Cargo.toml inválido em {}: {e}", p.display()),
            ErroArch::Rust(p, e) => write!(f, "Rust inválido em {}: {e}", p.display()),
        }
    }
}

impl std::error::Error for ErroArch {}

struct Manifesto {
    nome: String,
    pacote: String,
    biblioteca: String,
    deps: Vec<String>,
    pasta: PathBuf,
}

impl Workspace {
    /// Lê `<raiz>/crates/*/Cargo.toml` e o código em `src/` de cada um.
    pub fn carregar(raiz: &Path) -> Result<Workspace, ErroArch> {
        let pasta_crates = raiz.join("crates");
        let mut manifestos = Vec::new();
        let mut entradas: Vec<PathBuf> = fs::read_dir(&pasta_crates)
            .map_err(|e| ErroArch::Ler(pasta_crates.clone(), e))?
            .filter_map(|e| e.ok().map(|e| e.path()))
            .filter(|p| p.join("Cargo.toml").is_file())
            .collect();
        entradas.sort();
        for pasta in entradas {
            manifestos.push(ler_manifesto(&pasta)?);
        }

        // Pacote (`sagyou-core`) e biblioteca (`sagyou_core`) → nome curto (`core`).
        let mut curto: HashMap<String, String> = HashMap::new();
        for m in &manifestos {
            curto.insert(m.pacote.clone(), m.nome.clone());
            curto.insert(m.biblioteca.clone(), m.nome.clone());
        }

        let mut crates = Vec::new();
        for m in manifestos {
            let deps = m
                .deps
                .iter()
                .map(|d| curto.get(d).cloned().unwrap_or_else(|| d.clone()))
                .collect::<BTreeSet<_>>()
                .into_iter()
                .collect();
            let modulos = ler_modulos(&m.nome, &m.pasta.join("src"), &curto)?;
            crates.push(Crate {
                nome: m.nome,
                pacote: m.pacote,
                deps,
                modulos,
            });
        }
        Ok(Workspace { crates })
    }

    pub fn crate_(&self, nome: &str) -> Option<&Crate> {
        self.crates.iter().find(|c| c.nome == nome)
    }
}

fn ler_manifesto(pasta: &Path) -> Result<Manifesto, ErroArch> {
    let arquivo = pasta.join("Cargo.toml");
    let texto = fs::read_to_string(&arquivo).map_err(|e| ErroArch::Ler(arquivo.clone(), e))?;
    let tabela: toml::Table = texto
        .parse()
        .map_err(|e: toml::de::Error| ErroArch::Toml(arquivo.clone(), e.to_string()))?;
    let pacote = tabela
        .get("package")
        .and_then(|p| p.get("name"))
        .and_then(|n| n.as_str())
        .ok_or_else(|| ErroArch::Toml(arquivo.clone(), "sem [package] name".into()))?
        .to_string();
    let biblioteca = tabela
        .get("lib")
        .and_then(|l| l.get("name"))
        .and_then(|n| n.as_str())
        .map(str::to_string)
        .unwrap_or_else(|| pacote.replace('-', "_"));
    let nome = pasta
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();

    let mut deps = Vec::new();
    let mut tabelas: Vec<&toml::Table> = Vec::new();
    for chave in ["dependencies", "build-dependencies"] {
        if let Some(t) = tabela.get(chave).and_then(|t| t.as_table()) {
            tabelas.push(t);
        }
    }
    if let Some(alvos) = tabela.get("target").and_then(|t| t.as_table()) {
        for alvo in alvos.values() {
            for chave in ["dependencies", "build-dependencies"] {
                if let Some(t) = alvo.get(chave).and_then(|t| t.as_table()) {
                    tabelas.push(t);
                }
            }
        }
    }
    for t in tabelas {
        for (chave, valor) in t {
            // `foo = { package = "bar" }` depende de `bar`.
            let real = valor
                .get("package")
                .and_then(|p| p.as_str())
                .unwrap_or(chave.as_str());
            deps.push(real.to_string());
        }
    }
    Ok(Manifesto {
        nome,
        pacote,
        biblioteca,
        deps,
        pasta: pasta.to_path_buf(),
    })
}

/// Caminho de módulo de um arquivo dentro de `src/`.
fn caminho_do_arquivo(crate_nome: &str, src: &Path, arquivo: &Path) -> Vec<String> {
    let mut seg = vec![crate_nome.to_string()];
    let relativo = arquivo.strip_prefix(src).unwrap_or(arquivo);
    let partes: Vec<String> = relativo
        .components()
        .map(|c| c.as_os_str().to_string_lossy().into_owned())
        .collect();
    for (i, parte) in partes.iter().enumerate() {
        let ultima = i + 1 == partes.len();
        if !ultima {
            seg.push(parte.clone());
            continue;
        }
        let base = parte.trim_end_matches(".rs");
        if !(base == "mod" || (i == 0 && (base == "lib" || base == "main"))) {
            seg.push(base.to_string());
        }
    }
    seg
}

fn arquivos_rs(pasta: &Path, saida: &mut Vec<PathBuf>) -> Result<(), ErroArch> {
    if !pasta.is_dir() {
        return Ok(());
    }
    let mut entradas: Vec<PathBuf> = fs::read_dir(pasta)
        .map_err(|e| ErroArch::Ler(pasta.to_path_buf(), e))?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .collect();
    entradas.sort();
    for p in entradas {
        if p.is_dir() {
            arquivos_rs(&p, saida)?;
        } else if p.extension().is_some_and(|e| e == "rs") {
            saida.push(p);
        }
    }
    Ok(())
}

#[derive(Default)]
struct Acumulado {
    arquivo: PathBuf,
    brutos: Vec<Vec<String>>,
    macros: BTreeSet<String>,
    tipos: BTreeSet<String>,
}

struct Coletor<'a> {
    pilha: Vec<String>,
    arquivo: &'a Path,
    saida: &'a mut BTreeMap<Vec<String>, Acumulado>,
}

fn e_cfg_test(attrs: &[syn::Attribute]) -> bool {
    attrs.iter().any(|a| {
        if !a.path().is_ident("cfg") {
            return false;
        }
        match &a.meta {
            syn::Meta::List(lista) => {
                let texto = lista.tokens.to_string();
                texto
                    .split(|c: char| !c.is_alphanumeric() && c != '_')
                    .any(|t| t == "test")
                    && !texto.contains("not")
            }
            _ => false,
        }
    })
}

fn attrs_do_item(item: &syn::Item) -> &[syn::Attribute] {
    match item {
        syn::Item::Const(i) => &i.attrs,
        syn::Item::Enum(i) => &i.attrs,
        syn::Item::ExternCrate(i) => &i.attrs,
        syn::Item::Fn(i) => &i.attrs,
        syn::Item::ForeignMod(i) => &i.attrs,
        syn::Item::Impl(i) => &i.attrs,
        syn::Item::Macro(i) => &i.attrs,
        syn::Item::Mod(i) => &i.attrs,
        syn::Item::Static(i) => &i.attrs,
        syn::Item::Struct(i) => &i.attrs,
        syn::Item::Trait(i) => &i.attrs,
        syn::Item::TraitAlias(i) => &i.attrs,
        syn::Item::Type(i) => &i.attrs,
        syn::Item::Union(i) => &i.attrs,
        syn::Item::Use(i) => &i.attrs,
        _ => &[],
    }
}

impl Coletor<'_> {
    fn atual(&mut self) -> &mut Acumulado {
        let arquivo = self.arquivo.to_path_buf();
        let entrada = self.saida.entry(self.pilha.clone()).or_default();
        if entrada.arquivo.as_os_str().is_empty() {
            entrada.arquivo = arquivo;
        }
        entrada
    }

    fn achatar(&mut self, prefixo: &mut Vec<String>, arvore: &syn::UseTree) {
        match arvore {
            syn::UseTree::Path(p) => {
                prefixo.push(p.ident.to_string());
                self.achatar(prefixo, &p.tree);
                prefixo.pop();
            }
            syn::UseTree::Name(n) => {
                let mut c = prefixo.clone();
                if n.ident != "self" {
                    c.push(n.ident.to_string());
                }
                self.atual().brutos.push(c);
            }
            syn::UseTree::Rename(r) => {
                let mut c = prefixo.clone();
                if r.ident != "self" {
                    c.push(r.ident.to_string());
                }
                self.atual().brutos.push(c);
            }
            syn::UseTree::Glob(_) => {
                let c = prefixo.clone();
                self.atual().brutos.push(c);
            }
            syn::UseTree::Group(g) => {
                for item in &g.items {
                    self.achatar(prefixo, item);
                }
            }
        }
    }
}

impl<'ast> Visit<'ast> for Coletor<'_> {
    fn visit_item(&mut self, item: &'ast syn::Item) {
        if e_cfg_test(attrs_do_item(item)) {
            return;
        }
        syn::visit::visit_item(self, item);
    }

    fn visit_item_mod(&mut self, m: &'ast syn::ItemMod) {
        if m.content.is_some() {
            self.pilha.push(m.ident.to_string());
            self.atual();
            syn::visit::visit_item_mod(self, m);
            self.pilha.pop();
        }
    }

    fn visit_item_use(&mut self, u: &'ast syn::ItemUse) {
        let mut prefixo = Vec::new();
        self.achatar(&mut prefixo, &u.tree);
    }

    fn visit_path(&mut self, p: &'ast syn::Path) {
        if p.segments.len() >= 2 {
            let c: Vec<String> = p.segments.iter().map(|s| s.ident.to_string()).collect();
            self.atual().brutos.push(c);
        }
        syn::visit::visit_path(self, p);
    }

    fn visit_macro(&mut self, m: &'ast syn::Macro) {
        if let Some(ultimo) = m.path.segments.last() {
            let nome = ultimo.ident.to_string();
            self.atual().macros.insert(nome);
        }
        syn::visit::visit_macro(self, m);
    }

    fn visit_type_path(&mut self, t: &'ast syn::TypePath) {
        if let Some(ultimo) = t.path.segments.last() {
            let nome = ultimo.ident.to_string();
            self.atual().tipos.insert(nome);
        }
        syn::visit::visit_type_path(self, t);
    }
}

fn ler_modulos(
    crate_nome: &str,
    src: &Path,
    curto: &HashMap<String, String>,
) -> Result<Vec<Modulo>, ErroArch> {
    let mut arquivos = Vec::new();
    arquivos_rs(src, &mut arquivos)?;
    let mut acumulado: BTreeMap<Vec<String>, Acumulado> = BTreeMap::new();
    for arquivo in &arquivos {
        let texto = fs::read_to_string(arquivo).map_err(|e| ErroArch::Ler(arquivo.clone(), e))?;
        let ast =
            syn::parse_file(&texto).map_err(|e| ErroArch::Rust(arquivo.clone(), e.to_string()))?;
        let mut coletor = Coletor {
            pilha: caminho_do_arquivo(crate_nome, src, arquivo),
            arquivo,
            saida: &mut acumulado,
        };
        coletor.atual();
        if e_cfg_test(&ast.attrs) {
            continue;
        }
        coletor.visit_file(&ast);
    }

    let conhecidos: BTreeSet<Vec<String>> = acumulado.keys().cloned().collect();
    let mut modulos = Vec::new();
    for (pilha, acc) in acumulado {
        let usa: BTreeSet<String> = acc
            .brutos
            .iter()
            .filter_map(|bruto| resolver(&pilha, bruto, curto, &conhecidos))
            .map(|c| c.join("::"))
            .collect();
        modulos.push(Modulo {
            caminho: pilha.join("::"),
            arquivo: acc.arquivo,
            usa: usa.into_iter().collect(),
            macros: acc.macros.into_iter().collect(),
            tipos: acc.tipos.into_iter().collect(),
        });
    }
    Ok(modulos)
}

/// Resolve um caminho como o compilador: `crate::`, `self::`, `super::`, o nome de
/// um crate do workspace e um módulo filho do módulo atual viram caminho completo.
fn resolver(
    atual: &[String],
    bruto: &[String],
    curto: &HashMap<String, String>,
    conhecidos: &BTreeSet<Vec<String>>,
) -> Option<Vec<String>> {
    let primeiro = bruto.first()?;
    let crate_nome = atual.first()?.clone();
    match primeiro.as_str() {
        "crate" => {
            let mut c = vec![crate_nome];
            c.extend_from_slice(&bruto[1..]);
            Some(c)
        }
        "self" => {
            let mut c = atual.to_vec();
            c.extend_from_slice(&bruto[1..]);
            Some(c)
        }
        "super" => {
            let mut base = atual.to_vec();
            let mut i = 0;
            while bruto.get(i).is_some_and(|s| s == "super") {
                if base.len() > 1 {
                    base.pop();
                }
                i += 1;
            }
            base.extend_from_slice(&bruto[i..]);
            Some(base)
        }
        _ => {
            if let Some(nome) = curto.get(primeiro) {
                let mut c = vec![nome.clone()];
                c.extend_from_slice(&bruto[1..]);
                return Some(c);
            }
            let mut filho = atual.to_vec();
            filho.push(primeiro.clone());
            if conhecidos.contains(&filho) {
                filho.extend_from_slice(&bruto[1..]);
                return Some(filho);
            }
            Some(bruto.to_vec())
        }
    }
}

/// `*` casa um segmento; `**` casa zero ou mais. Segmentos separados por `::`.
pub fn casa(padrao: &str, caminho: &str) -> bool {
    let p: Vec<&str> = padrao.split("::").collect();
    let c: Vec<&str> = caminho.split("::").collect();
    casa_seg(&p, &c)
}

fn casa_seg(p: &[&str], c: &[&str]) -> bool {
    match p.first() {
        None => c.is_empty(),
        Some(&"**") => (0..=c.len()).any(|i| casa_seg(&p[1..], &c[i..])),
        Some(&"*") => !c.is_empty() && casa_seg(&p[1..], &c[1..]),
        Some(seg) => c.first() == Some(seg) && casa_seg(&p[1..], &c[1..]),
    }
}

#[cfg(test)]
mod tests {
    use super::casa;

    #[test]
    fn padroes() {
        assert!(casa("*::domain::**", "sync::domain"));
        assert!(casa("*::domain::**", "sync::domain::conflito::x"));
        assert!(!casa("*::domain::**", "sync::adapters"));
        assert!(casa("std::fs::**", "std::fs::metadata"));
        assert!(!casa("*::app::**", "app::x"));
        assert!(casa("core", "core"));
    }
}

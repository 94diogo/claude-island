//! Aprovar pelo celular com o ntfy (https://ntfy.sh ou um servidor próprio).
//!
//! Pedido de permissão: o PC publica no tópico `topico` uma notificação com dois botões
//! http. O botão, tocado no celular, posta "allow <id> <código>" ou "deny <id> <código>" no
//! tópico `resposta`, que o PC escuta em fluxo. Os dois tópicos são nomes sorteados (quem
//! não sabe o nome não lê nem escreve) e cada pedido tem um código de uso único, então uma
//! resposta velha ou inventada não aprova nada.

use std::io::{BufRead, BufReader};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};

use crate::{write_log, Shared};

/// `n` bytes aleatórios do sistema, em hexadecimal.
pub fn random_hex(n: usize) -> String {
    let mut b = vec![0u8; n];
    let _ = getrandom::getrandom(&mut b);
    b.iter().map(|x| format!("{x:02x}")).collect()
}

/// Sorteia os tópicos que faltarem. Devolve true se mudou algo.
pub fn ensure_topics(cfg: &mut Value) -> bool {
    let mut changed = false;
    for k in ["topico", "resposta"] {
        if cfg["celular"][k].as_str().unwrap_or("").len() < 16 {
            cfg["celular"][k] = json!(format!("ci-{}", random_hex(12)));
            changed = true;
        }
    }
    changed
}

/// Troca os dois tópicos por novos (quem assinou os antigos para de receber).
pub fn new_topics(cfg: &mut Value) {
    cfg["celular"]["topico"] = json!("");
    cfg["celular"]["resposta"] = json!("");
    ensure_topics(cfg);
}

fn server(cfg: &Value) -> String {
    cfg["celular"]["servidor"]
        .as_str()
        .filter(|s| s.starts_with("https://") || s.starts_with("http://"))
        .unwrap_or("https://ntfy.sh")
        .trim_end_matches('/')
        .to_string()
}

fn publish(cfg: &Value, body: Value) -> Result<(), String> {
    ureq::post(&server(cfg))
        .timeout(Duration::from_secs(10))
        .set("Content-Type", "application/json")
        .send_string(&body.to_string())
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// Título, detalhe e pasta de um pedido de permissão, para a notificação.
pub fn describe(ev: &Value) -> (String, String, String) {
    let tool = ev["tool_name"].as_str().unwrap_or("");
    let input = &ev["tool_input"];
    let short = |s: &str| {
        let s = s.lines().next().unwrap_or("");
        if s.chars().count() > 240 { format!("{}…", s.chars().take(240).collect::<String>()) } else { s.to_string() }
    };
    let (title, detail) = match tool {
        "Bash" | "PowerShell" => ("Claude quer rodar um comando".to_string(), short(input["command"].as_str().unwrap_or(""))),
        "Edit" | "Write" | "MultiEdit" | "NotebookEdit" => (
            "Claude quer editar um arquivo".to_string(),
            short(input["file_path"].as_str().or(input["notebook_path"].as_str()).unwrap_or("")),
        ),
        "WebFetch" => ("Claude quer abrir um site".to_string(), short(input["url"].as_str().unwrap_or(""))),
        t => (format!("Claude quer usar {}", t.rsplit("__").next().unwrap_or(t)), short(&input.to_string())),
    };
    let pasta = ev["cwd"].as_str().unwrap_or("").rsplit(['/', '\\']).find(|s| !s.is_empty()).unwrap_or("").to_string();
    (title, detail, pasta)
}

/// Manda o pedido para o celular com Permitir e Negar.
pub fn notify_permission(cfg: &Value, id: u64, code: &str, title: &str, detail: &str, pasta: &str) {
    let reply = format!("{}/{}", server(cfg), cfg["celular"]["resposta"].as_str().unwrap_or(""));
    let action = |label: &str, verb: &str| {
        json!({ "action": "http", "label": label, "url": reply, "method": "POST",
                "body": format!("{verb} {id} {code}"), "clear": true })
    };
    let message = if pasta.is_empty() { detail.to_string() } else { format!("{detail}\n{pasta}") };
    let body = json!({
        "topic": cfg["celular"]["topico"],
        "title": title,
        "message": message,
        "priority": 5,
        "tags": ["robot"],
        "actions": [action("Permitir", "allow"), action("Negar", "deny")],
    });
    match publish(cfg, body) {
        Ok(()) => write_log(&format!("[celular] pedido {id} enviado")),
        Err(e) => write_log(&format!("[celular] não enviou o pedido {id}: {e}")),
    }
}

/// Notificação de teste, para conferir se o celular recebe.
pub fn send_test(cfg: &Value) -> Result<(), String> {
    publish(cfg, json!({
        "topic": cfg["celular"]["topico"],
        "title": "Claude Island",
        "message": "Teste: se você está vendo isto, os pedidos de permissão vão chegar aqui.",
        "tags": ["white_check_mark"],
    }))
}

/// Escuta o tópico de resposta enquanto "celular" estiver ligado. Reconecta sozinho e
/// recomeça quando o servidor ou o tópico mudam nas configurações.
pub fn listen_loop(app: AppHandle, shared: Arc<Shared>) {
    loop {
        let cfg = shared.cfg.lock().unwrap().clone();
        if !cfg["celular"]["ligado"].as_bool().unwrap_or(false) {
            thread::sleep(Duration::from_secs(3));
            continue;
        }
        let url = format!("{}/{}/json", server(&cfg), cfg["celular"]["resposta"].as_str().unwrap_or(""));
        // o ntfy manda keepalive a cada ~45 s; sem nada por 90 s, a conexão caiu
        let agent = ureq::AgentBuilder::new()
            .timeout_connect(Duration::from_secs(10))
            .timeout_read(Duration::from_secs(90))
            .build();
        match agent.get(&url).call() {
            Ok(resp) => {
                write_log("[celular] escutando respostas");
                for line in BufReader::new(resp.into_reader()).lines() {
                    let Ok(line) = line else { break };
                    let now = shared.cfg.lock().unwrap().clone();
                    if now["celular"] != cfg["celular"] {
                        break; // mudou nas configurações: reconecta com os valores novos
                    }
                    let Ok(v) = serde_json::from_str::<Value>(&line) else { continue };
                    if v["event"] == "message" {
                        handle_reply(&app, &shared, v["message"].as_str().unwrap_or(""));
                    }
                }
            }
            Err(e) => {
                write_log(&format!("[celular] sem conexão com o servidor: {e}"));
                thread::sleep(Duration::from_secs(15));
            }
        }
    }
}

fn handle_reply(app: &AppHandle, shared: &Arc<Shared>, msg: &str) {
    let p: Vec<&str> = msg.split_whitespace().collect();
    let [verb, id, code] = p[..] else { return };
    let allow = match verb {
        "allow" => true,
        "deny" => false,
        _ => return,
    };
    let Ok(id) = id.parse::<u64>() else { return };
    let ok = shared.nonces.lock().unwrap().get(&id).map(|n| n == code).unwrap_or(false);
    if !ok {
        write_log(&format!("[celular] resposta para o pedido {id} ignorada: código não confere ou pedido já fechado"));
        return;
    }
    shared.nonces.lock().unwrap().remove(&id);
    if let Some(tx) = shared.pending.lock().unwrap().remove(&id) {
        let _ = tx.send(serde_json::json!({ "kind": "perm", "allow": allow, "always": false }));
        let _ = app.emit("island-expire", id);
        write_log(&format!("[celular] pedido {id}: {}", if allow { "permitido" } else { "negado" }));
    }
}

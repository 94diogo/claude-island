//! Atualização automática pelo release do GitHub (latest.json assinado no CI).
//! Procura 20 s depois de abrir e a cada 6 h; achou, a ilha avisa e um clique instala.

use std::sync::Arc;
use std::thread;
use std::time::Duration;

use tauri::{AppHandle, Emitter};
use tauri_plugin_updater::UpdaterExt;

use crate::{write_log, Shared};

async fn check(app: &AppHandle) -> Result<Option<String>, String> {
    let updater = app.updater().map_err(|e| e.to_string())?;
    let found = updater.check().await.map_err(|e| e.to_string())?;
    Ok(found.map(|u| u.version))
}

pub fn check_loop(app: AppHandle, shared: Arc<Shared>) {
    thread::sleep(Duration::from_secs(20));
    loop {
        let on = shared.cfg.lock().unwrap()["atualizacao"]["procurar"].as_bool().unwrap_or(true);
        if on {
            match tauri::async_runtime::block_on(check(&app)) {
                Ok(Some(v)) => {
                    write_log(&format!("[atualizacao] versão {v} disponível"));
                    *shared.update.lock().unwrap() = Some(v.clone());
                    let _ = app.emit("island-update", v);
                }
                Ok(None) => write_log("[atualizacao] já está na versão mais nova"),
                Err(e) => write_log(&format!("[atualizacao] não deu para procurar: {e}")),
            }
        }
        thread::sleep(Duration::from_secs(6 * 60 * 60));
    }
}

/// Procura agora (botão nas configurações). Devolve a versão nova, se houver.
#[tauri::command]
pub async fn check_update(app: AppHandle, state: tauri::State<'_, Arc<Shared>>) -> Result<Option<String>, String> {
    let r = check(&app).await?;
    if let Some(v) = &r {
        *state.update.lock().unwrap() = Some(v.clone());
        let _ = app.emit("island-update", v.clone());
    }
    Ok(r)
}

/// Baixa, instala e reinicia. No Windows o instalador aparece só com a barra de progresso.
#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), String> {
    let updater = app.updater().map_err(|e| e.to_string())?;
    let Some(update) = updater.check().await.map_err(|e| e.to_string())? else {
        return Err("Já está na versão mais nova.".into());
    };
    write_log(&format!("[atualizacao] instalando {}", update.version));
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|e| e.to_string())?;
    app.restart();
}

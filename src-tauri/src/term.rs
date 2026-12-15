//! "Abrir terminal": traz para a frente a janela de onde a sessão do Claude Code roda.
//! O hook manda o pid do processo que o chamou; daqui sobe pela árvore de processos
//! (shell -> claude -> shell -> terminal) até achar um processo com janela visível.
//! Só no Windows por enquanto; nos outros sistemas devolve false e a ilha não mostra o botão.

#[cfg(windows)]
pub fn focus_process_window(pid: u32) -> bool {
    use std::collections::HashMap;
    use windows::core::BOOL;
    use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM};
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowTextLengthW, GetWindowThreadProcessId, IsIconic, IsWindowVisible,
        SetForegroundWindow, ShowWindow, SW_RESTORE,
    };

    // pai de cada processo
    let mut parent: HashMap<u32, u32> = HashMap::new();
    unsafe {
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return false };
        let mut e = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        if Process32FirstW(snap, &mut e).is_ok() {
            loop {
                parent.insert(e.th32ProcessID, e.th32ParentProcessID);
                if Process32NextW(snap, &mut e).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snap);
    }

    struct Find {
        pid: u32,
        hwnd: Option<HWND>,
    }
    unsafe extern "system" fn each(h: HWND, l: LPARAM) -> BOOL {
        let f = &mut *(l.0 as *mut Find);
        let mut p = 0u32;
        GetWindowThreadProcessId(h, Some(&mut p));
        if p == f.pid && IsWindowVisible(h).as_bool() && GetWindowTextLengthW(h) > 0 {
            f.hwnd = Some(h);
            return BOOL(0); // achou: para
        }
        BOOL(1)
    }

    let mut cur = pid;
    for _ in 0..12 {
        if cur == 0 || cur == std::process::id() {
            break;
        }
        let mut f = Find { pid: cur, hwnd: None };
        unsafe {
            let _ = EnumWindows(Some(each), LPARAM(&mut f as *mut Find as isize));
        }
        if let Some(h) = f.hwnd {
            unsafe {
                if IsIconic(h).as_bool() {
                    let _ = ShowWindow(h, SW_RESTORE);
                }
                let _ = SetForegroundWindow(h);
            }
            return true;
        }
        match parent.get(&cur) {
            Some(&p) if p != cur => cur = p,
            _ => break,
        }
    }
    false
}

#[cfg(not(windows))]
pub fn focus_process_window(_pid: u32) -> bool {
    false
}

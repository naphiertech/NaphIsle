use std::collections::HashMap;
use std::time::Instant;

use crate::error::{AppResult, NaphIsleError};
use crate::live_huds::read_power_snapshot;
use crate::models::{SystemVitalsState, VitalsProcess};
use crate::storage::now_millis;

const HISTORY_LEN: usize = 18;

const PROTECTED_PROCESS_NAMES: &[&str] = &[
    "system",
    "system idle process",
    "registry",
    "smss.exe",
    "csrss.exe",
    "wininit.exe",
    "services.exe",
    "lsass.exe",
    "winlogon.exe",
    "dwm.exe",
    "explorer.exe",
    "svchost.exe",
    "fontdrvhost.exe",
    "memory compression",
    "naphisle.exe",
];

pub fn is_terminatable_pid(pid: u32, own_pid: u32, process_name: &str) -> bool {
    if pid <= 4 || pid == own_pid {
        return false;
    }
    let lower = process_name.trim().to_lowercase();
    !PROTECTED_PROCESS_NAMES.iter().any(|&p| p == lower)
}

pub fn compute_cpu_percent(prev: (u64, u64, u64), curr: (u64, u64, u64)) -> u8 {
    let idle_delta = curr.0.saturating_sub(prev.0);
    let kernel_delta = curr.1.saturating_sub(prev.1);
    let user_delta = curr.2.saturating_sub(prev.2);
    let total = kernel_delta.saturating_add(user_delta);
    if total == 0 {
        return 0;
    }
    let busy = total.saturating_sub(idle_delta);
    ((busy as f64 / total as f64) * 100.0)
        .round()
        .clamp(0.0, 100.0) as u8
}

pub fn compute_net_kbps(prev_bytes: u64, curr_bytes: u64, elapsed_sec: f64) -> f64 {
    if elapsed_sec <= 0.05 || curr_bytes < prev_bytes {
        return 0.0;
    }
    let kbps = (curr_bytes - prev_bytes) as f64 / 1024.0 / elapsed_sec;
    (kbps * 10.0).round() / 10.0
}

pub fn rank_top_processes(mut items: Vec<VitalsProcess>, limit: usize) -> Vec<VitalsProcess> {
    items.sort_by(|a, b| {
        b.cpu_percent
            .total_cmp(&a.cpu_percent)
            .then_with(|| b.memory_mb.cmp(&a.memory_mb))
    });
    items.truncate(limit);
    items
}

fn push_history<T>(buf: &mut Vec<T>, val: T) {
    buf.push(val);
    if buf.len() > HISTORY_LEN {
        let excess = buf.len() - HISTORY_LEN;
        buf.drain(0..excess);
    }
}

pub struct VitalsSampler {
    prev_sys_times: Option<(u64, u64, u64)>,
    prev_net: Option<(u64, u64, Instant)>,
    prev_proc_times: HashMap<u32, u64>,
    prev_proc_instant: Option<Instant>,
    cpu_history: Vec<u8>,
    ram_history: Vec<u8>,
    net_history: Vec<f64>,
}

impl VitalsSampler {
    pub fn new() -> Self {
        Self {
            prev_sys_times: None,
            prev_net: None,
            prev_proc_times: HashMap::new(),
            prev_proc_instant: None,
            cpu_history: Vec::with_capacity(HISTORY_LEN),
            ram_history: Vec::with_capacity(HISTORY_LEN),
            net_history: Vec::with_capacity(HISTORY_LEN),
        }
    }

    pub fn sample(&mut self) -> SystemVitalsState {
        let now = Instant::now();

        let sys_times = read_system_times();
        let cpu_percent = match (self.prev_sys_times, sys_times) {
            (Some(prev), Some(curr)) => compute_cpu_percent(prev, curr),
            _ => 0,
        };
        if sys_times.is_some() {
            self.prev_sys_times = sys_times;
        }

        let (ram_used_gb, ram_total_gb, ram_percent) = read_memory_status();

        let (net_down_kbps, net_up_kbps) = if let Some((rx, tx)) = read_network_octets() {
            let rates = if let Some((prev_rx, prev_tx, prev_at)) = self.prev_net {
                let dt = now.duration_since(prev_at).as_secs_f64();
                (
                    compute_net_kbps(prev_rx, rx, dt),
                    compute_net_kbps(prev_tx, tx, dt),
                )
            } else {
                (0.0, 0.0)
            };
            self.prev_net = Some((rx, tx, now));
            rates
        } else {
            (0.0, 0.0)
        };

        let power = read_power_snapshot();

        let dt_proc = self
            .prev_proc_instant
            .map(|t| now.duration_since(t).as_secs_f64())
            .unwrap_or(0.0);
        let (top_processes, next_proc_times) =
            read_top_processes(&self.prev_proc_times, dt_proc);
        self.prev_proc_times = next_proc_times;
        self.prev_proc_instant = Some(now);

        push_history(&mut self.cpu_history, cpu_percent);
        push_history(&mut self.ram_history, ram_percent);
        push_history(
            &mut self.net_history,
            ((net_down_kbps + net_up_kbps) * 10.0).round() / 10.0,
        );

        SystemVitalsState {
            cpu_percent,
            ram_used_gb,
            ram_total_gb,
            ram_percent,
            net_down_kbps,
            net_up_kbps,
            battery_present: power.has_battery,
            battery_percent: if power.has_battery {
                Some(power.percent)
            } else {
                None
            },
            battery_charging: power.charging,
            cpu_history: self.cpu_history.clone(),
            ram_history: self.ram_history.clone(),
            net_history: self.net_history.clone(),
            top_processes,
            timestamp: now_millis(),
        }
    }

    /// Lightweight idle sampler that only reads CPU times, RAM status, and battery
    /// (skipping process enumeration, icon extraction, and network octets).
    pub fn sample_compact(&mut self) -> SystemVitalsState {
        let sys_times = read_system_times();
        let cpu_percent = match (self.prev_sys_times, sys_times) {
            (Some(prev), Some(curr)) => compute_cpu_percent(prev, curr),
            _ => 0,
        };
        if sys_times.is_some() {
            self.prev_sys_times = sys_times;
        }
        let (ram_used_gb, ram_total_gb, ram_percent) = read_memory_status();
        let power = read_power_snapshot();

        SystemVitalsState {
            cpu_percent,
            ram_used_gb,
            ram_total_gb,
            ram_percent,
            net_down_kbps: 0.0,
            net_up_kbps: 0.0,
            battery_present: power.has_battery,
            battery_percent: if power.has_battery {
                Some(power.percent)
            } else {
                None
            },
            battery_charging: power.charging,
            cpu_history: self.cpu_history.clone(),
            ram_history: self.ram_history.clone(),
            net_history: self.net_history.clone(),
            top_processes: Vec::new(),
            timestamp: now_millis(),
        }
    }
}

#[cfg(windows)]
fn filetime_to_u64(ft: windows::Win32::Foundation::FILETIME) -> u64 {
    (u64::from(ft.dwHighDateTime) << 32) | u64::from(ft.dwLowDateTime)
}

#[cfg(windows)]
fn read_system_times() -> Option<(u64, u64, u64)> {
    use windows::Win32::Foundation::FILETIME;
    use windows::Win32::System::Threading::GetSystemTimes;

    unsafe {
        let mut idle = FILETIME::default();
        let mut kernel = FILETIME::default();
        let mut user = FILETIME::default();
        GetSystemTimes(Some(&mut idle), Some(&mut kernel), Some(&mut user)).ok()?;
        Some((
            filetime_to_u64(idle),
            filetime_to_u64(kernel),
            filetime_to_u64(user),
        ))
    }
}

#[cfg(not(windows))]
fn read_system_times() -> Option<(u64, u64, u64)> {
    None
}

#[cfg(windows)]
fn read_memory_status() -> (f64, f64, u8) {
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};

    unsafe {
        let mut mem = MEMORYSTATUSEX {
            dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32,
            ..Default::default()
        };
        if GlobalMemoryStatusEx(&mut mem).is_err() || mem.ullTotalPhys == 0 {
            return (0.0, 0.0, 0);
        }
        let total_gb = mem.ullTotalPhys as f64 / (1024.0 * 1024.0 * 1024.0);
        let used_bytes = mem.ullTotalPhys.saturating_sub(mem.ullAvailPhys);
        let used_gb = used_bytes as f64 / (1024.0 * 1024.0 * 1024.0);
        let pct = mem.dwMemoryLoad.min(100) as u8;
        (
            (used_gb * 10.0).round() / 10.0,
            (total_gb * 10.0).round() / 10.0,
            pct,
        )
    }
}

#[cfg(not(windows))]
fn read_memory_status() -> (f64, f64, u8) {
    (0.0, 0.0, 0)
}

#[cfg(windows)]
fn read_network_octets() -> Option<(u64, u64)> {
    use windows::Win32::NetworkManagement::IpHelper::{
        FreeMibTable, GetIfTable2, MIB_IF_TABLE2,
    };
    use windows::Win32::NetworkManagement::Ndis::IfOperStatusUp;

    unsafe {
        let mut table_ptr: *mut MIB_IF_TABLE2 = std::ptr::null_mut();
        if GetIfTable2(&mut table_ptr).is_err() || table_ptr.is_null() {
            return None;
        }
        let num = (*table_ptr).NumEntries as usize;
        let rows_ptr = (*table_ptr).Table.as_ptr();
        let rows = std::slice::from_raw_parts(rows_ptr, num);

        let mut total_in = 0u64;
        let mut total_out = 0u64;
        for row in rows {
            // Skip loopback (24) and tunnel (131) interfaces; only sum active hardware/virtual NICs
            if row.OperStatus != IfOperStatusUp || row.Type == 24 || row.Type == 131 {
                continue;
            }
            if row.InterfaceAndOperStatusFlags._bitfield & 0x01 == 0 {
                // Non-hardware filter interface; skip to avoid double-counting packets
                continue;
            }
            total_in = total_in.saturating_add(row.InOctets);
            total_out = total_out.saturating_add(row.OutOctets);
        }

        FreeMibTable(table_ptr as *const _);
        Some((total_in, total_out))
    }
}

#[cfg(not(windows))]
fn read_network_octets() -> Option<(u64, u64)> {
    None
}

#[cfg(windows)]
fn read_top_processes(
    prev_times: &HashMap<u32, u64>,
    elapsed_sec: f64,
) -> (Vec<VitalsProcess>, HashMap<u32, u64>) {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::{CloseHandle, FILETIME};
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::ProcessStatus::{K32GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS};
    use windows::Win32::System::Threading::{
        GetProcessTimes, OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };

    let own_pid = std::process::id();
    let num_cpus = std::thread::available_parallelism()
        .map(|n| n.get() as f64)
        .unwrap_or(1.0)
        .max(1.0);

    let mut next_times = HashMap::new();
    let mut candidates: Vec<(u32, String, f64, u64, Option<String>)> = Vec::new();

    unsafe {
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return (Vec::new(), next_times);
        };
        let mut entry = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        if Process32FirstW(snap, &mut entry).is_ok() {
            loop {
                let pid = entry.th32ProcessID;
                if pid > 4 {
                    let end = entry
                        .szExeFile
                        .iter()
                        .position(|&c| c == 0)
                        .unwrap_or(entry.szExeFile.len());
                    let name = String::from_utf16_lossy(&entry.szExeFile[..end]);

                    if let Ok(handle) =
                        OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid)
                    {
                        let mut creation = FILETIME::default();
                        let mut exit = FILETIME::default();
                        let mut kernel = FILETIME::default();
                        let mut user = FILETIME::default();
                        let cpu_pct = if GetProcessTimes(
                            handle,
                            &mut creation,
                            &mut exit,
                            &mut kernel,
                            &mut user,
                        )
                        .is_ok()
                        {
                            let total_100ns =
                                filetime_to_u64(kernel).saturating_add(filetime_to_u64(user));
                            next_times.insert(pid, total_100ns);
                            if elapsed_sec > 0.1 {
                                if let Some(&prev) = prev_times.get(&pid) {
                                    let delta_sec =
                                        total_100ns.saturating_sub(prev) as f64 / 10_000_000.0;
                                    ((delta_sec / (elapsed_sec * num_cpus)) * 100.0)
                                        .clamp(0.0, 100.0)
                                } else {
                                    0.0
                                }
                            } else {
                                0.0
                            }
                        } else {
                            0.0
                        };

                        let mut mem = PROCESS_MEMORY_COUNTERS::default();
                        let mem_mb = if K32GetProcessMemoryInfo(
                            handle,
                            &mut mem,
                            std::mem::size_of::<PROCESS_MEMORY_COUNTERS>() as u32,
                        )
                        .as_bool()
                        {
                            (mem.WorkingSetSize as u64) / (1024 * 1024)
                        } else {
                            0
                        };

                        let mut path_buf = vec![0u16; 512];
                        let mut path_len = path_buf.len() as u32;
                        let exe_path = if QueryFullProcessImageNameW(
                            handle,
                            PROCESS_NAME_WIN32,
                            PWSTR(path_buf.as_mut_ptr()),
                            &mut path_len,
                        )
                        .is_ok()
                            && path_len > 0
                        {
                            Some(String::from_utf16_lossy(&path_buf[..path_len as usize]))
                        } else {
                            None
                        };

                        let _ = CloseHandle(handle);

                        if mem_mb > 0 || cpu_pct > 0.0 {
                            candidates.push((
                                pid,
                                name,
                                (cpu_pct * 10.0).round() / 10.0,
                                mem_mb,
                                exe_path,
                            ));
                        }
                    }
                }
                if Process32NextW(snap, &mut entry).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snap);
    }

    // Sort first so we only extract icons for the final top 3!
    candidates.sort_by(|a, b| b.2.total_cmp(&a.2).then_with(|| b.3.cmp(&a.3)));
    candidates.truncate(3);

    let top = candidates
        .into_iter()
        .map(|(pid, name, cpu_percent, memory_mb, exe_path)| {
            let icon_data_url = exe_path
                .as_deref()
                .and_then(crate::icons::extract_exe_icon_data_url);
            let can_terminate = is_terminatable_pid(pid, own_pid, &name);
            VitalsProcess {
                pid,
                name,
                cpu_percent,
                memory_mb,
                icon_data_url,
                can_terminate,
            }
        })
        .collect();

    (rank_top_processes(top, 3), next_times)
}

#[cfg(not(windows))]
fn read_top_processes(
    _prev_times: &HashMap<u32, u64>,
    _elapsed_sec: f64,
) -> (Vec<VitalsProcess>, HashMap<u32, u64>) {
    (Vec::new(), HashMap::new())
}

#[cfg(windows)]
pub fn terminate_process_safe(pid: u32) -> AppResult<()> {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, TerminateProcess, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_TERMINATE,
    };

    let own_pid = std::process::id();
    if pid <= 4 || pid == own_pid {
        return Err(NaphIsleError::InvalidInput(
            "Cannot terminate protected system or NaphIsle process".into(),
        ));
    }

    unsafe {
        // Verify process name before terminating
        if let Ok(query_h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
            let mut buf = vec![0u16; 512];
            let mut len = buf.len() as u32;
            let name = if QueryFullProcessImageNameW(
                query_h,
                PROCESS_NAME_WIN32,
                PWSTR(buf.as_mut_ptr()),
                &mut len,
            )
            .is_ok()
                && len > 0
            {
                let full = String::from_utf16_lossy(&buf[..len as usize]);
                full.rsplit(['\\', '/']).next().unwrap_or("").to_string()
            } else {
                String::new()
            };
            let _ = CloseHandle(query_h);
            if !name.is_empty() && !is_terminatable_pid(pid, own_pid, &name) {
                return Err(NaphIsleError::InvalidInput(format!(
                    "{name} is a protected system process"
                )));
            }
        }

        let handle = OpenProcess(PROCESS_TERMINATE, false, pid)
            .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        let res = TerminateProcess(handle, 1);
        let _ = CloseHandle(handle);
        res.map_err(|e| NaphIsleError::Platform(e.to_string()))?;
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn terminate_process_safe(_pid: u32) -> AppResult<()> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cpu_and_network_delta_math() {
        // 25% idle -> 75% busy
        assert_eq!(
            compute_cpu_percent((100, 200, 200), (200, 400, 400)),
            75
        );
        // Zero delta returns 0 safely
        assert_eq!(compute_cpu_percent((50, 50, 50), (50, 50, 50)), 0);

        // 2048 KB over 2 seconds = 1024.0 KB/s
        assert_eq!(
            compute_net_kbps(1_000_000, 1_000_000 + 2_097_152, 2.0),
            1024.0
        );
        // Counter wrap / negative delta returns 0 safely
        assert_eq!(compute_net_kbps(5000, 1000, 2.0), 0.0);
    }

    #[test]
    fn protected_pid_guard_blocks_system_and_self() {
        assert!(!is_terminatable_pid(0, 9999, "System Idle Process"));
        assert!(!is_terminatable_pid(4, 9999, "System"));
        assert!(!is_terminatable_pid(9999, 9999, "naphisle.exe"));
        assert!(!is_terminatable_pid(512, 9999, "csrss.exe"));
        assert!(!is_terminatable_pid(800, 9999, "Explorer.EXE"));
        assert!(is_terminatable_pid(4242, 9999, "chrome.exe"));
    }

    #[test]
    fn ranks_top_processes_by_cpu_then_memory() {
        let list = vec![
            VitalsProcess {
                pid: 1,
                name: "a.exe".into(),
                cpu_percent: 2.0,
                memory_mb: 500,
                icon_data_url: None,
                can_terminate: true,
            },
            VitalsProcess {
                pid: 2,
                name: "b.exe".into(),
                cpu_percent: 12.5,
                memory_mb: 200,
                icon_data_url: None,
                can_terminate: true,
            },
            VitalsProcess {
                pid: 3,
                name: "c.exe".into(),
                cpu_percent: 2.0,
                memory_mb: 900,
                icon_data_url: None,
                can_terminate: true,
            },
            VitalsProcess {
                pid: 4,
                name: "d.exe".into(),
                cpu_percent: 0.5,
                memory_mb: 1200,
                icon_data_url: None,
                can_terminate: true,
            },
        ];
        let ranked = rank_top_processes(list, 3);
        assert_eq!(ranked.len(), 3);
        assert_eq!(ranked[0].pid, 2);
        assert_eq!(ranked[1].pid, 3);
        assert_eq!(ranked[2].pid, 1);
    }
}

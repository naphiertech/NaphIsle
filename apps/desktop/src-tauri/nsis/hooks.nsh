!macro NaphIsleStopRunningApp
  ; Gracefully close any running NaphIsle instance before replacing or removing
  ; binaries so upgrades and uninstalls never hit file-in-use locks.
  ; Ignore non-zero exit when NaphIsle is not currently running.
  nsExec::Exec 'cmd /C taskkill /IM naphisle.exe /T >NUL 2>&1'
  Pop $0
  Sleep 350
  nsExec::Exec 'cmd /C taskkill /F /IM naphisle.exe /T >NUL 2>&1'
  Pop $0
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro NaphIsleStopRunningApp
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro NaphIsleStopRunningApp
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Only run uninstall cleanup on genuine uninstalls, never during in-place upgrades.
  ${If} $UpdateMode <> 1
    ; Always remove the per-user "Start with Windows" autostart registry value.
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "NaphIsle"

    ; Honor Tauri's built-in default-unchecked "Delete app data" checkbox
    ; (or explicit /DELETEAPPDATA). Silent (/S) and passive (/P) uninstalls
    ; preserve user data by default and never block on modal prompts.
    ${If} $DeleteAppDataCheckboxState = 1
      Delete "$LOCALAPPDATA\NaphIsle\naphisle.db"
      Delete "$LOCALAPPDATA\NaphIsle\naphisle.db-wal"
      Delete "$LOCALAPPDATA\NaphIsle\naphisle.db-shm"
      Delete "$LOCALAPPDATA\NaphIsle\settings.json"
      Delete "$LOCALAPPDATA\NaphIsle\settings.json.tmp"
      Delete "$LOCALAPPDATA\NaphIsle\bridge-port.txt"
      RMDir /r "$LOCALAPPDATA\NaphIsle\clipboard-images"
      RMDir "$LOCALAPPDATA\NaphIsle"
    ${EndIf}
  ${EndIf}
!macroend

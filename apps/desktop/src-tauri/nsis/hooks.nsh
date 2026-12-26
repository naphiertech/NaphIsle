!macro BezellStopRunningApp
  ; Gracefully close any running Bezell instance before replacing or removing
  ; binaries so upgrades and uninstalls never hit file-in-use locks.
  ; Ignore non-zero exit when Bezell is not currently running.
  nsExec::Exec 'cmd /C taskkill /IM bezell.exe /T >NUL 2>&1'
  Pop $0
  Sleep 350
  nsExec::Exec 'cmd /C taskkill /F /IM bezell.exe /T >NUL 2>&1'
  Pop $0
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro BezellStopRunningApp
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro BezellStopRunningApp
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Only run uninstall cleanup on genuine uninstalls, never during in-place upgrades.
  ${If} $UpdateMode <> 1
    ; Always remove the per-user "Start with Windows" autostart registry value.
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Bezell"

    ; Honor Tauri's built-in default-unchecked "Delete app data" checkbox
    ; (or explicit /DELETEAPPDATA). Silent (/S) and passive (/P) uninstalls
    ; preserve user data by default and never block on modal prompts.
    ${If} $DeleteAppDataCheckboxState = 1
      Delete "$LOCALAPPDATA\Bezell\bezell.db"
      Delete "$LOCALAPPDATA\Bezell\bezell.db-wal"
      Delete "$LOCALAPPDATA\Bezell\bezell.db-shm"
      Delete "$LOCALAPPDATA\Bezell\settings.json"
      Delete "$LOCALAPPDATA\Bezell\settings.json.tmp"
      Delete "$LOCALAPPDATA\Bezell\bridge-port.txt"
      RMDir /r "$LOCALAPPDATA\Bezell\clipboard-images"
      RMDir "$LOCALAPPDATA\Bezell"
    ${EndIf}
  ${EndIf}
!macroend

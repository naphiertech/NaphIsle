!macro NSIS_HOOK_PREINSTALL
  ; Gracefully close any running NaphIsle instance before replacing binaries
  ; so upgrades never hit file-in-use locks. Ignore non-zero exit when not running.
  nsExec::Exec '"$SYSDIR\taskkill.exe" /IM naphisle.exe /T'
  Pop $0
  Sleep 500
  nsExec::Exec '"$SYSDIR\taskkill.exe" /F /IM naphisle.exe /T'
  Pop $0
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Only run uninstall cleanup on genuine uninstalls, never during in-place upgrades.
  ${If} $UpdateMode <> 1
    ; Always remove the per-user "Start with Windows" autostart registry value.
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "NaphIsle"

    ; Preserve local user data on silent (/S) uninstalls or when no data folder exists.
    IfSilent naphisle_postuninstall_skip_data
    IfFileExists "$LOCALAPPDATA\NaphIsle\*.*" 0 naphisle_postuninstall_skip_data
      MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 \
        "Do you also want to delete your local NaphIsle data (notes, clipboard history, and settings) in %LOCALAPPDATA%\NaphIsle?$\r$\n$\r$\nSelect No to keep your personal data." \
        IDNO naphisle_postuninstall_skip_data
      RMDir /r "$LOCALAPPDATA\NaphIsle"
    naphisle_postuninstall_skip_data:
  ${EndIf}
!macroend

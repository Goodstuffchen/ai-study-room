; 解除安裝時先還原 Claude 和 Codex 的設定，再刪檔案。更新時不問也不執行。
; 一鍵式的解除安裝按下「確定」後會切成安靜模式，帶 /SD 的問題就不會出現。
; 所以要在 customUnInit 問，而且不加 /SD；真的用 /S 執行時不問，當作保留。
!macro customUnInit
  Var /GLOBAL studyPurge
  StrCpy $studyPurge ""
  ${ifNot} ${isUpdated}
    ${GetParameters} $R0
    ClearErrors
    ${GetOptions} $R0 "/S" $R1
    ${if} ${Errors}
      MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Claude 和 Codex 裡由書房加上的設定會自動還原。$\r$\n$\r$\n要不要連書房自己的紀錄和設定（暱稱、顏色、視窗位置）一起刪除？$\r$\n$\r$\n之後可能再裝回來的話，請選「否」保留。" IDNO keepData
      StrCpy $studyPurge " --purge"
      keepData:
    ${endIf}
    ClearErrors
  ${endIf}
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --uninstall$studyPurge'
    ; 剛結束的程式檔可能還被鎖住幾秒，先重試到刪掉為止（最多 20 秒），否則會留在資料夾裡
    StrCpy $R2 0
    waitDelete:
    ClearErrors
    Delete "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ${ifNot} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      Goto deleted
    ${endIf}
    IntOp $R2 $R2 + 1
    IntCmp $R2 40 deleted
    Sleep 500
    Goto waitDelete
    deleted:
    ClearErrors
  ${endIf}
!macroend

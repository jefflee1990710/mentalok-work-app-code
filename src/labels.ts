/** @module workcode/labels — host document language, then browser locale. */
// open, save, download, dirty, discard, failure, download request, saved older,
// diff, close, apply, format, go, line, errors, limit, undo, preview
export const labels={
  en:['Open','Save as','Download','Unsaved','Discard unsaved changes?','Operation failed. Check permissions and UTF-8 input (2 MiB max).','Download requested. Check the file.','Saved earlier version. New changes remain.','Diff','Close','Apply','Format JSON','Go','Line','JSON errors','Limit exceeded','Undo','Preview'],
  'zh-Hant':['開啟','另存新檔','下載','尚未儲存','捨棄目前未儲存的變更？','操作未完成，請檢查權限及 UTF-8 文字檔（上限 2 MiB）。','已請求下載，請確認檔案已儲存。','已儲存先前版本，仍有新變更。','差異','關閉','套用','格式化 JSON','前往','行號','JSON 錯誤','超出限制','復原','預覽'],
  'zh-Hans':['打开','另存为','下载','未保存','放弃未保存的更改？','操作失败，请检查权限及 UTF-8 文件（最大 2 MiB）。','已请求下载，请检查文件。','已保存先前版本，仍有新更改。','差异','关闭','应用','格式化 JSON','转到','行号','JSON 错误','超出限制','撤销','预览'],
  ja:['開く','名前を付けて保存','ダウンロード','未保存','未保存の変更を破棄しますか？','権限と UTF-8 ファイル（最大 2 MiB）を確認してください。','ダウンロードを確認してください。','以前の版を保存しました。変更が残っています。','差分','閉じる','適用','JSON 整形','移動','行','JSON エラー','制限超過','元に戻す','プレビュー'],
  ko:['열기','다른 이름으로 저장','다운로드','저장 안 됨','변경 사항을 버리시겠습니까?','권한 및 UTF-8 파일(최대 2 MiB)을 확인하세요.','다운로드를 확인하세요.','이전 버전 저장됨. 새 변경 사항이 남아 있습니다.','차이','닫기','적용','JSON 정렬','이동','줄','JSON 오류','한도 초과','실행 취소','미리 보기'],
  es:['Abrir','Guardar como','Descargar','Sin guardar','¿Descartar cambios?','Compruebe los permisos y el archivo UTF-8 (máx. 2 MiB).','Verifique la descarga.','Versión anterior guardada. Quedan cambios.','Diferencias','Cerrar','Aplicar','Formatear JSON','Ir','Línea','Errores JSON','Límite superado','Deshacer','Vista previa'],
  fr:['Ouvrir','Enregistrer sous','Télécharger','Non enregistré','Abandonner les modifications ?','Vérifiez les droits et le fichier UTF-8 (2 MiB max.).','Vérifiez le téléchargement.','Version précédente enregistrée. Modifications restantes.','Différences','Fermer','Appliquer','Formater JSON','Aller','Ligne','Erreurs JSON','Limite dépassée','Annuler','Aperçu'],
  de:['Öffnen','Speichern unter','Herunterladen','Ungespeichert','Änderungen verwerfen?','Rechte und UTF-8-Datei prüfen (max. 2 MiB).','Download prüfen.','Vorige Version gespeichert. Änderungen verbleiben.','Vergleich','Schließen','Anwenden','JSON formatieren','Gehe zu','Zeile','JSON-Fehler','Limit überschritten','Rückgängig','Vorschau'],
  pt:['Abrir','Salvar como','Baixar','Não salvo','Descartar alterações?','Verifique as permissões e o arquivo UTF-8 (máx. 2 MiB).','Verifique o download.','Versão anterior salva. Há novas alterações.','Diferenças','Fechar','Aplicar','Formatar JSON','Ir','Linha','Erros JSON','Limite excedido','Desfazer','Prévia'],
  vi:['Mở','Lưu thành','Tải xuống','Chưa lưu','Bỏ thay đổi chưa lưu?','Kiểm tra quyền và tệp UTF-8 (tối đa 2 MiB).','Kiểm tra tệp tải xuống.','Đã lưu bản cũ. Còn thay đổi mới.','So sánh','Đóng','Áp dụng','Định dạng JSON','Đi tới','Dòng','Lỗi JSON','Vượt giới hạn','Hoàn tác','Xem trước'],
  th:['เปิด','บันทึกเป็น','ดาวน์โหลด','ยังไม่บันทึก','ทิ้งการเปลี่ยนแปลงหรือไม่','ตรวจสอบสิทธิ์และไฟล์ UTF-8 (สูงสุด 2 MiB)','ตรวจสอบไฟล์ที่ดาวน์โหลด','บันทึกเวอร์ชันก่อนหน้าแล้ว ยังมีการแก้ไขใหม่','เปรียบเทียบ','ปิด','ใช้','จัดรูปแบบ JSON','ไปที่','บรรทัด','ข้อผิดพลาด JSON','เกินขีดจำกัด','เลิกทำ','ดูตัวอย่าง'],
  id:['Buka','Simpan sebagai','Unduh','Belum disimpan','Buang perubahan?','Periksa izin dan berkas UTF-8 (maks. 2 MiB).','Periksa unduhan.','Versi lama disimpan. Ada perubahan baru.','Perbedaan','Tutup','Terapkan','Format JSON','Ke','Baris','Kesalahan JSON','Batas terlampaui','Urungkan','Pratinjau']
} as const;
export function locale(value:string):keyof typeof labels {
  const lang=value.toLowerCase().replaceAll('_','-');
  if(lang.startsWith('zh')) return /-(hant|tw|hk|mo)\b/.test(lang)?'zh-Hant':'zh-Hans';
  const code=lang.split('-')[0];
  return Object.hasOwn(labels,code)?code as keyof typeof labels:'en';
}
export function messages(value:string){
  const [open,save,download,dirty,discard,failure,requested,older,diff,close,apply,format,go,line,errors,limit,undo,preview]=labels[locale(value)];
  return {open,save,download,dirty,discard,failure,requested,older,diff,close,apply,format,go,line,errors,limit,undo,preview};
}
export type Labels=ReturnType<typeof messages>;

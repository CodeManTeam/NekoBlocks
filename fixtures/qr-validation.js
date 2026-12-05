let qrResult = 0;
onStart(() => {
 scanQRCode();
 qrResult = qrCodeResult();
 showQRCodeResult();
 scanQRCodeLegacy();
});

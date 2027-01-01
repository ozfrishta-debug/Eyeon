// Add Google Play App Signing's SHA-256 here when it is available.
export const SHA256_CERT_FINGERPRINTS = [
  "30:8E:D0:51:9C:4F:75:F0:98:F9:D5:BF:CC:63:A4:36:2F:05:2C:4A:25:87:D7:38:48:F1:15:8A:C5:BA:52:40",
];

export const ASSET_LINKS = [
  {
    relation: ["delegate_permission/common.handle_all_urls"],
    target: {
      namespace: "android_app",
      package_name: "com.peekspot.app",
      sha256_cert_fingerprints: SHA256_CERT_FINGERPRINTS,
    },
  },
];

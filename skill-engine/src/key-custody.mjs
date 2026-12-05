export const KEY_PURPOSES = Object.freeze({
  approval: Object.freeze({ role: "owner-approver", action: "skill.approve" }),
  release: Object.freeze({ role: "owner-releaser", action: "skill.release" }),
  publishing: Object.freeze({ role: "owner-publisher", action: "skill.publish" })
});

export function validateKeyPurpose(role, allowedActions) {
  const purpose = Object.values(KEY_PURPOSES).find((candidate) => candidate.role === role);
  if (!purpose || !Array.isArray(allowedActions) ||
      allowedActions.length !== 1 || allowedActions[0] !== purpose.action) {
    throw new Error("Operational key purpose and permissions do not match.");
  }
  return true;
}

export function validateKeyCustodyProvider(provider) {
  if (!provider || typeof provider !== "object" || typeof provider.createKey !== "function" ||
      typeof provider.getPublicKey !== "function" || typeof provider.sign !== "function" ||
      typeof provider.destroyKey !== "function") {
    throw new Error("A private-key storage provider implementing createKey, getPublicKey, sign, and destroyKey is required.");
  }
  if (typeof provider.exportPrivateKey === "function") {
    throw new Error("Private-key storage providers must not expose private-key export.");
  }
  return true;
}

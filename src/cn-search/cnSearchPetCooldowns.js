export function createCnSearchPetCooldownProjector(sources) {
  const batchSources = new Map(sources.filter(source => source.binding === 'normal-companion-source-slot-catalogue')
    .map(source => [source.pet.id, { slots: source.slots,
      linkedSkills: new Map((source.linkedSkills ?? []).map(profile => [profile.skillId, profile])),
      logic: new Map(source.sourceTables.skillsub_logic.map(row => [row.skillId, row])) }]));

  return (pets, observationMs, beforeInputs = false) => {
    const byInstance = new Map(pets?.instances.map(pet => [pet.instanceId, batchSources.get(pet.petId)]));
    const cooldowns = new Map();
    // Start receipts retain runtime order. The engine assigns each timer on
    // a non-passive cast, and a later cast may overwrite it with a shorter one.
    for (const receipt of pets?.receipts ?? []) {
      if (receipt.kind !== 'native-pet-skill-start' || receipt.timeMs > observationMs ||
          beforeInputs && receipt.timeMs === observationMs) continue;
      const source = byInstance.get(receipt.nativePetInstanceId);
      if (!source) continue;
      const linked = receipt.nativePetSkillTrigger && source.linkedSkills.get(receipt.skillId);
      const profile = linked || source.slots[receipt.slot];
      // Cast form changes replace the control/program, while cooldowns use
      // the owned level's base logic selected before the form is resolved.
      const level = profile?.levels.find(row => row.level === receipt.skillLevel);
      const logic = source.logic.get(level?.controlId);
      if (profile?.skillId !== receipt.skillId || !logic) throw new Error(`奇波施技 ${receipt.nativePetCastId} 缺少冷却逻辑来源`);

      const owner = { ownerKind: 'kibo', ownerId: receipt.nativePetInstanceId, actorId: receipt.actorId };
      if (logic.GCD > 0) cooldowns.set(`${owner.ownerId}:gcd`, {
        ...owner, kind: 'gcd', remainingMs: receipt.timeMs + logic.GCD - observationMs,
      });
      if (logic.selfCDGroup > 0 && logic.selfCD > 0) cooldowns.set(`${owner.ownerId}:self:${logic.selfCDGroup}`, {
        ...owner, kind: 'self-group', groupId: logic.selfCDGroup, remainingMs: receipt.timeMs + logic.selfCD - observationMs,
      });
      if (logic.publicCDGroup > 0 && logic.publicCD > 0) cooldowns.set(`public:${logic.publicCDGroup}`, {
        ownerKind: 'battle', kind: 'public-group', groupId: logic.publicCDGroup, remainingMs: receipt.timeMs + logic.publicCD - observationMs,
      });
    }
    return [...cooldowns.values()].filter(row => row.remainingMs > 0);
  };
}

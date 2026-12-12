/**
 * Emoji per health & care kind — the same map as the phone app
 * (src/components/health/healthEmoji.ts there; founder decision 3, 2026-12-10).
 * Kept in step by hand: the web never imports from the RN repo.
 */
export function healthKindEmoji(kind: string): string {
  switch (kind) {
    case 'vaccination':
    case 'vaccination_influenza':
    case 'vaccination_ehv':
      return '💉';
    case 'medication':
    case 'deworming':
      return '💊';
    case 'farrier':
      return '🔨';
    case 'dentist':
    case 'dental':
      return '🦷';
    case 'laser':
      return '💡';
    case 'vet':
    case 'vet_check':
    case 'treatment':
      return '🩺';
    case 'physio':
    case 'osteopath':
      return '🧘';
    case 'soundness_check':
      return '✅';
    case 'fei_passport':
      return '🪪';
    case 'bandage':
    case 'injury':
      return '🩹';
    case 'nebulising':
      return '💨';
    case 'medicine_wash':
      return '🧴';
    case 'clipping':
      return '✂️';
    default:
      return '📝';
  }
}

import { StyleSheet } from 'react-native';

export const inventoryOperationContentStyles = StyleSheet.create({
  container: { flex: 1 },
  listContent: { padding: 16 },
  empty: { padding: 40, alignItems: 'center' },
  confirmOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2,6,23,0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 24,
    padding: 24,
    gap: 14,
    alignItems: 'center',
    elevation: 16,
  },
  confirmIcon: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: '#fff1f2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmIconText: { color: '#e11d48', fontSize: 30, fontWeight: '900' },
  confirmActions: { width: '100%', flexDirection: 'row', gap: 10, marginTop: 6 },
  confirmCancelButton: {
    flex: 1,
    borderRadius: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDeleteButton: {
    flex: 1,
    borderRadius: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e11d48',
  },
  cancelStageError: {
    color: '#e11d48',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
});

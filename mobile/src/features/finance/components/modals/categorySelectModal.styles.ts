import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 12,
    height: '82%',
  },
  modalContentDark: {
    backgroundColor: '#0f172a',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  titleDark: {
    color: '#f8fafc',
  },
  closeBtn: {
    padding: 4,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    paddingHorizontal: 10,
    marginTop: 12,
    marginBottom: 8,
  },
  searchContainerDark: {
    backgroundColor: '#1e293b',
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: 14,
    color: '#0f172a',
  },
  searchInputDark: {
    color: '#f8fafc',
  },
  clearSearchBtn: {
    padding: 4,
  },
  list: {
    flex: 1,
    minHeight: 0,
  },
  listContent: {
    paddingVertical: 4,
  },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  childRow: {
    marginTop: 1,
  },
  treeBranch: {
    alignSelf: 'stretch',
  },
  expandButton: {
    width: 30,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandSpacer: {
    width: 30,
    height: 38,
  },
  optionButton: {
    flex: 1,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  childOptionButton: {
    borderLeftWidth: 1,
    borderLeftColor: '#e2e8f0',
    marginLeft: 2,
    paddingLeft: 12,
  },
  optionSelected: {
    backgroundColor: '#eff6ff',
  },
  optionSelectedDark: {
    backgroundColor: '#1e3a8a55',
  },
  optionText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: '#334155',
  },
  parentOptionText: {
    fontWeight: '700',
  },
  optionTextDark: {
    color: '#cbd5e1',
  },
  optionTextSelected: {
    color: '#2563eb',
    fontWeight: '700',
  },
  radio: {
    width: 18,
    height: 18,
    borderWidth: 1.5,
    borderColor: '#94a3b8',
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDark: {
    borderColor: '#64748b',
  },
  radioSelected: {
    borderColor: '#2563eb',
  },
  radioDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#2563eb',
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 10,
    marginTop: 6,
    gap: 10,
  },
  footerDark: {
    borderTopColor: '#334155',
  },
  selectedSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  selectedLabel: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '600',
  },
  selectedLabelDark: {
    color: '#94a3b8',
  },
  selectedValue: {
    flex: 1,
    color: '#0f172a',
    fontSize: 12,
    fontWeight: '700',
  },
  selectedValueDark: {
    color: '#f8fafc',
  },
  confirmButton: {
    minHeight: 44,
    borderRadius: 11,
    backgroundColor: '#2563eb',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  confirmButtonDisabled: {
    opacity: 0.45,
  },
  confirmButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  emptyContainer: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#94a3b8',
    textAlign: 'center',
  },
  emptyTextDark: {
    color: '#64748b',
  },
});

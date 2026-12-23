import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { UserPlus } from 'lucide-react-native';
import { useAuth } from '../../../contexts/AuthContext';
import { NewCustomerModal } from './NewCustomerModal';
import { customerFormColors } from './customerRegistrationStyles';

export function NewCustomerAction({ dark }: { dark: boolean }) {
  const [open, setOpen] = useState(false);
  const { canUsePermission } = useAuth();
  const colors = customerFormColors(dark);
  if (!canUsePermission('createEditPeople', ['manager'])) return null;

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={[styles.button, { borderColor: colors.border }]}
      >
        <UserPlus size={18} color={colors.blue} />
        <Text style={[styles.label, { color: colors.blue }]}>Novo cliente</Text>
      </TouchableOpacity>
      {open && <NewCustomerModal dark={dark} onClose={() => setOpen(false)} />}
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 10,
  },
  label: { fontSize: 14, fontWeight: '700' },
});

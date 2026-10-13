import { useEffect, useState } from 'react';
import type { User } from '@/types';
import { Overlay, ModalBox, CloseX, Field, Row2, ModalActions, Button } from '@/components/ui';
import { CloseIcon } from '@/components/icons';
import { useT } from '@/contexts/LocaleContext';

interface ProfileEditModalProps {
  open: boolean;
  user: User;
  onClose: () => void;
  onSave: (patch: Partial<Pick<User, 'name' | 'age' | 'location' | 'bio' | 'teams'>>) => void;
}

export function ProfileEditModal({ open, user, onClose, onSave }: ProfileEditModalProps) {
  const { t } = useT();
  const [name, setName] = useState(user.name);
  const [age, setAge] = useState(user.age);
  const [location, setLocation] = useState(user.location);
  const [bio, setBio] = useState(user.bio);
  const [teams, setTeams] = useState(user.teams);

  useEffect(() => {
    if (open) {
      setName(user.name);
      setAge(user.age);
      setLocation(user.location);
      setBio(user.bio);
      setTeams(user.teams);
    }
  }, [open, user]);

  return (
    <Overlay $open={open}>
      <ModalBox>
        <CloseX onClick={onClose}>
          <CloseIcon size={16} />
        </CloseX>
        <h2>{t('profileEdit.title')}</h2>

        <Field>
          <label>{t('profileEdit.name')}</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Row2>
          <Field>
            <label>{t('profileEdit.age')}</label>
            <input type="number" value={age} onChange={(e) => setAge(e.target.value)} />
          </Field>
          <Field>
            <label>{t('profileEdit.location')}</label>
            <input type="text" placeholder={t('profileEdit.locationPlaceholder')} value={location} onChange={(e) => setLocation(e.target.value)} />
          </Field>
        </Row2>
        <Field>
          <label>{t('profileEdit.bio')}</label>
          <textarea placeholder={t('profileEdit.bioPlaceholder')} value={bio} onChange={(e) => setBio(e.target.value)} />
        </Field>
        <Field>
          <label>{t('profileEdit.teams')}</label>
          <input type="text" placeholder={t('profileEdit.teamsPlaceholder')} value={teams} onChange={(e) => setTeams(e.target.value)} />
        </Field>

        <ModalActions>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            $variant="solid"
            onClick={() => {
              onSave({ name: name.trim() || 'Colecionador(a)', age, location, bio, teams });
              onClose();
            }}
          >
            {t('common.save')}
          </Button>
        </ModalActions>
      </ModalBox>
    </Overlay>
  );
}

import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import * as api from '@/utils/api';
import { useAuth, useUser } from '@/contexts/AuthContext';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { Button, Field, Input, Panel, Textarea } from '@/components/ui';
import { AccountPanel } from '@/components/AccountPanel';
import { PhotoInput } from '@/components/PhotoInput';

const Form = styled.form`
  display: grid;
  gap: 20px;
  max-width: 620px;
  margin: 0 auto;

  > section {
    display: grid;
    gap: 16px;
  }
`;
const Photo = styled.div`
  width: 150px;
`;
const Footer = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 10px;
`;

export function ProfileEditPage() {
  const { t } = useT();
  const user = useUser();
  const { updateUser } = useAuth();
  const { notify, notifyError } = useFeedback();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: user.name, age: user.age, location: user.location, bio: user.bio, teams: user.teams });
  // só vai pro servidor se mudar: undefined mantém a foto atual
  const [avatar, setAvatar] = useState<string | null | undefined>(undefined);
  const [uploads, setUploads] = useState(0);

  const save = useMutation({
    mutationFn: () => api.updateProfile({ ...form, ...(avatar !== undefined && { avatar }) }),
    onSuccess: (res) => {
      updateUser(res.user);
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      notify(t('profile.saved'));
      navigate('/perfil', { replace: true });
    },
    onError: notifyError,
  });
  const text = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <>
      <Form onSubmit={handleSubmit}>
        <h1>{t('profileEdit.title')}</h1>
        <Panel>
          <Photo>
            <PhotoInput
              label={t('profile.changePhoto')}
              hint={t('shirtForm.addPhoto')}
              value={avatar === undefined ? user.avatar : avatar}
              onUploaded={([image]) => setAvatar(image.url)}
              onRemove={() => setAvatar(null)}
              onBusyChange={(d) => setUploads((n) => n + d)}
            />
          </Photo>
          <Field label={t('profileEdit.name')}>
            <Input {...text('name')} required maxLength={80} />
          </Field>
          <Field label={t('profileEdit.age')}>
            <Input {...text('age')} type="number" inputMode="numeric" min={1} max={120} />
          </Field>
          <Field label={t('profileEdit.location')}>
            <Input {...text('location')} maxLength={120} placeholder={t('profileEdit.locationPlaceholder')} />
          </Field>
          <Field label={t('profileEdit.bio')}>
            <Textarea {...text('bio')} maxLength={1000} placeholder={t('profileEdit.bioPlaceholder')} />
          </Field>
          <Field label={t('profileEdit.teams')}>
            <Input {...text('teams')} maxLength={300} placeholder={t('profileEdit.teamsPlaceholder')} />
          </Field>
        </Panel>
        <Footer>
          <Button type="button" $variant="quiet" onClick={() => navigate(-1)}>
            {t('common.cancel')}
          </Button>
          <Button $variant="solid" disabled={save.isPending || uploads > 0}>
            {save.isPending ? t('common.saving') : t('common.save')}
          </Button>
        </Footer>
      </Form>
      <AccountPanel />
    </>
  );
}

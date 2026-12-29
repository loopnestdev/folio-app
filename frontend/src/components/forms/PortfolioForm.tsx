import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Input, Textarea } from '../ui/Input';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { Modal, ModalActions } from '../ui/Modal';
import type { Portfolio, PortfolioGroup } from '../../types';

const portfolioSchema = z.object({
  name:        z.string().min(1, 'Name is required').max(100, 'Name is too long'),
  description: z.string().max(500, 'Description is too long').optional(),
  currency:    z.string().min(1, 'Currency is required'),
  group_id:    z.string().nullable().optional(),
});

type PortfolioFormValues = z.infer<typeof portfolioSchema>;

const CURRENCIES = [
  { label: 'AUD – Australian Dollar', value: 'AUD' },
  { label: 'USD – US Dollar',         value: 'USD' },
  { label: 'EUR – Euro',              value: 'EUR' },
  { label: 'GBP – British Pound',     value: 'GBP' },
  { label: 'CAD – Canadian Dollar',   value: 'CAD' },
  { label: 'JPY – Japanese Yen',      value: 'JPY' },
  { label: 'SGD – Singapore Dollar',  value: 'SGD' },
  { label: 'HKD – Hong Kong Dollar',  value: 'HKD' },
];

interface PortfolioFormProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: PortfolioFormValues) => Promise<void>;
  defaultValues?: Partial<Portfolio>;
  mode?: 'create' | 'edit';
  /** Available groups for the optional group selector. */
  groups?: PortfolioGroup[];
}

export function PortfolioForm({
  open,
  onClose,
  onSubmit,
  defaultValues,
  mode = 'create',
  groups = [],
}: PortfolioFormProps) {
  const {
    register,
    handleSubmit,
    setValue,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PortfolioFormValues>({
    resolver: zodResolver(portfolioSchema),
    defaultValues: {
      name:        defaultValues?.name        || '',
      description: defaultValues?.description || '',
      currency:    defaultValues?.currency    || 'AUD',
      group_id:    defaultValues?.group_id    ?? null,
    },
  });

  const currency = useWatch({ control, name: 'currency' });
  const groupId  = useWatch({ control, name: 'group_id' });

  const handleClose = () => { reset(); onClose(); };

  const handleFormSubmit = async (values: PortfolioFormValues) => {
    // Map empty string back to null for group_id
    await onSubmit({ ...values, group_id: values.group_id || null });
    handleClose();
  };

  const groupOptions = [
    { label: 'No group', value: '' },
    ...groups.map((g) => ({ label: g.name, value: g.id })),
  ];

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={mode === 'create' ? 'Create Portfolio' : 'Edit Portfolio'}
      size="md"
    >
      <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
        <Input
          label="Portfolio Name"
          placeholder="e.g., Moomoo AUD"
          error={errors.name?.message}
          required
          {...register('name')}
        />

        <Select
          label="Currency"
          options={CURRENCIES}
          value={currency}
          onChange={(v) => setValue('currency', v)}
          error={errors.currency?.message}
          required
        />

        {groups.length > 0 && (
          <Select
            label="Group (optional)"
            options={groupOptions}
            value={groupId || ''}
            onChange={(v) => setValue('group_id', v || null)}
          />
        )}

        <Textarea
          label="Description"
          placeholder="Optional description for this portfolio"
          error={errors.description?.message}
          {...register('description')}
        />

        <ModalActions>
          <Button variant="ghost" type="button" onClick={handleClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" loading={isSubmitting}>
            {mode === 'create' ? 'Create Portfolio' : 'Save Changes'}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}

export type { PortfolioFormValues };

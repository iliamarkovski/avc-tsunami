import { useState, cloneElement, ReactElement } from 'react';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components';
import { Pencil, Plus, X } from 'lucide-react';
import { VisuallyHidden } from 'radix-ui';

type Props<T extends {} = {}> = {
  children?: ReactElement<T>;
  buttonLabel?: string;
  title: string;
  onClose?: () => void;
};

const EditDialog = <T extends { onClose?: () => void }>({ children, title, buttonLabel, onClose }: Props<T>) => {
  const [open, setOpen] = useState(false);

  const handleClose = () => {
    setOpen(false);
    onClose?.();
  };

  const childrenWithProps = children ? cloneElement(children, { onClose: handleClose } as T) : null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {buttonLabel ? (
          <Button variant="outline" size="icon" className="px-0 sm:px-4">
            <Plus />
            <span className="hidden sm:block">{buttonLabel}</span>
          </Button>
        ) : (
          <Button variant="ghost" size="icon" className="bg-background">
            <Pencil className="text-primary" />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="p-4 sm:p-6 [&>button:last-child]:hidden">
        <VisuallyHidden.Root>
          <DialogDescription>{title}</DialogDescription>
        </VisuallyHidden.Root>
        <div className="flex items-start justify-between gap-4">
          <DialogTitle>{title}</DialogTitle>
          <Button size="link" variant="ghost" onClick={handleClose}>
            <X />
          </Button>
        </div>
        {childrenWithProps}
      </DialogContent>
    </Dialog>
  );
};

export { EditDialog };

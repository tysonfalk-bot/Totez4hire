import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

const disputeFormSchema = z.object({
  reason: z.string().min(10, "Please provide at least 10 characters explaining the issue"),
});

type DisputeFormValues = z.infer<typeof disputeFormSchema>;

interface DisputeDialogProps {
  toteId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  toteDescription?: string;
}

export function DisputeDialog({ toteId, open, onOpenChange, toteDescription }: DisputeDialogProps) {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<DisputeFormValues>({
    resolver: zodResolver(disputeFormSchema),
    defaultValues: {
      reason: "",
    },
  });

  const disputeMutation = useMutation({
    mutationFn: async (data: DisputeFormValues) => {
      return apiRequest('POST', `/api/totes/${toteId}/dispute`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/disputes'] });
      queryClient.invalidateQueries({ queryKey: ['/api/driver'] });
      toast({
        title: "Dispute reported",
        description: "Your dispute has been submitted and will be reviewed by an administrator.",
      });
      form.reset();
      onOpenChange(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error submitting dispute",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const onSubmit = async (data: DisputeFormValues) => {
    setIsSubmitting(true);
    try {
      await disputeMutation.mutateAsync(data);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    form.reset();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]" data-testid="dialog-dispute">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-2">
            <div className="bg-destructive/10 p-2 rounded-md">
              <AlertTriangle className="h-5 w-5 text-destructive" />
            </div>
            <DialogTitle>Report a Dispute</DialogTitle>
          </div>
          <DialogDescription>
            {toteDescription 
              ? `Report an issue with delivery: ${toteDescription}`
              : "Describe the issue you experienced with this delivery."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reason for Dispute</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Please describe the issue in detail (e.g., item not delivered, item damaged, wrong location, payment issue, etc.)"
                      className="min-h-[120px]"
                      data-testid="textarea-dispute-reason"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    Provide as much detail as possible to help us resolve this issue quickly.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleCancel}
                disabled={isSubmitting}
                data-testid="button-cancel-dispute"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                data-testid="button-submit-dispute"
              >
                {isSubmitting ? "Submitting..." : "Submit Dispute"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}


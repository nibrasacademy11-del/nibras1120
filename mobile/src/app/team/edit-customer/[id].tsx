import { useLocalSearchParams } from 'expo-router';
import { Fail, Loading, Page } from '@/kit';
import { useQuery } from '@/lib/query';
import type { Customer } from '@/lib/team';
import { CustomerForm } from '@/screens/team/customer-form';

export default function EditCustomer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery<{ item: Customer }>(`/api/v2/customers/${id}`);
  return q.data ? <CustomerForm key={q.data.item.__v} x={q.data.item} /> : <Page t="عدّل بيانات العميل" home="/team/customers">{q.error ? <Fail e={q.error} retry={q.reload} /> : <Loading />}</Page>;
}

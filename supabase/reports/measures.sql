-- Read only. The five measures for the last 30 days. Totals, never names. What each one means is in private.measures.
set transaction read only;
select * from private.measures(private.today() - 30, private.today());

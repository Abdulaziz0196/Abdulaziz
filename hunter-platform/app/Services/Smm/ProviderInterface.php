<?php
declare(strict_types=1);

namespace App\Services\Smm;

/** Contract every SMM provider driver implements. */
interface ProviderInterface
{
    /** Place an order. data['order'] must contain the provider order id on success. */
    public function addOrder(string $serviceId, string $link, int $quantity): ProviderResult;

    /** Status for many orders. data[providerOrderId] = ['status'=>..., 'remains'=>..., 'start_count'=>..., 'charge'=>...] */
    public function status(array $providerOrderIds): ProviderResult;

    /** Service list: data = [['service'=>id,'name'=>..,'rate'=>..,'min'=>..,'max'=>..,'category'=>..,'refill'=>bool,'cancel'=>bool], ...] */
    public function services(): ProviderResult;

    /** data = ['balance'=>float,'currency'=>string] */
    public function balance(): ProviderResult;

    public function refill(string $providerOrderId): ProviderResult;

    public function cancel(string $providerOrderId): ProviderResult;
}

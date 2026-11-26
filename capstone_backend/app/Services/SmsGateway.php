<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;

class SmsGateway
{
    public function send(string $phone, string $text): array
    {
        $response = Http::withBasicAuth(
                config('services.sms_gateway.user'),
                config('services.sms_gateway.pass')
            )
            ->timeout(15)
            ->post(config('services.sms_gateway.url'), [
                'textMessage'  => ['text' => $text],
                'phoneNumbers' => [$this->normalize($phone)],
            ]);

        $response->throw();

        return $response->json();
    }

    // 09171234567 -> +639171234567
    private function normalize(string $phone): string
    {
        $digits = preg_replace('/\D+/', '', $phone);

        if (str_starts_with($digits, '63')) return '+' . $digits;
        if (str_starts_with($digits, '0'))  return '+63' . substr($digits, 1);
        if (strlen($digits) === 10)         return '+63' . $digits;

        return '+' . $digits;
    }
}
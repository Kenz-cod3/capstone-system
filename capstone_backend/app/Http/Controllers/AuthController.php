<?php

namespace App\Http\Controllers;

use App\Models\EmailVerification;
use App\Models\PasswordResetToken;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use App\Models\Shift;

use PHPMailer\PHPMailer\PHPMailer;

class AuthController extends Controller
{


    private function sendOtpEmail(User $user, string $subject = 'Your OTP Code', ?string $bodyOverride = null): bool
    {
        $otp = rand(100000, 999999);

        EmailVerification::updateOrCreate(
            ['user_id' => $user->id],
            [
                'verification_code' => $otp,
                'verified_at' => null,
                'expires_at' => now()->addSeconds(100),
            ]
        );

        $mail = new PHPMailer(true);

        try {
            $mail->isSMTP();
            $mail->Host = config('mail.mailers.smtp.host');
            $mail->SMTPAuth = true;

            $mail->Username = config('mail.mailers.smtp.username');
            $mail->Password = config('mail.mailers.smtp.password');

            $mail->SMTPSecure = config('mail.mailers.smtp.encryption', 'tls');
            $mail->Port = config('mail.mailers.smtp.port', 587);

            $mail->setFrom(
                config('mail.from.address'),
                config('mail.from.name')
            );
            $mail->addAddress($user->email);

            $mail->isHTML(true);
            $mail->Subject = $subject;
            $mail->Body = $bodyOverride ?? "
            <div style='font-family: Arial, sans-serif; max-width:600px; margin:auto; padding:20px; border:1px solid #e5e7eb; border-radius:10px;'>

                    <h2 style='color:#16a34a; text-align:center;'>
                        Lynn Ennia's Travelers Inn
                    </h2>

                    <p>Hello,</p>

                    <p>Your One-Time Password (OTP) for email verification is:</p>

                <div style='
                    text-align:center;
                    font-size:36px;
                    font-weight:bold;
                    letter-spacing:8px;
                    color:#16a34a;
                    margin:25px 0;
                '>
                    {$otp}
                </div>

                <p>
                    This OTP will expire in
                    <strong>100 seconds</strong>.
                </p>

                <p>
                    If you did not request this verification, you can safely ignore this email.
                </p>

                <hr>

                <small style='color:#6b7280;'>
                    Please do not share this code with anyone.
                </small>

            </div> ";
            $mail->send();

            return true;
        } catch (\Exception $e) {
            Log::error("Mail Error: " . $mail->ErrorInfo);

            // expire the code so the user can request a new one right away
            EmailVerification::where('user_id', $user->id)->update(['expires_at' => now()]);

            return false;
        }
    }

    //REGISTER
    public function register(Request $request)
    {
        $validated = $request->validate([
            'first_name' => 'required|string|max:255',
            'middle_name' => 'nullable|string|max:255',
            'last_name'  => 'required|string|max:255',
            'email'      => 'required|email',
            'password'   => 'required|string|min:8|confirmed',
            'contact_number' => [
                'nullable',
                'digits:11',
                'regex:/^09\d{9}$/',
            ],
            'address' => 'nullable|string',
        ], [
            'password.confirmed' => 'Passwords do not match.',
            'password.min' => 'Password must be at least 8 characters.',
        ]);

        //FORCE ROLE AS GUEST
        $validated['role'] = 'guest';
        $validated['password'] = Hash::make($validated['password']);
        $validated['is_active'] = true;

        $existingUser = User::where('email', $request->email)->first();

        if ($existingUser) {

            // IF VERIFIED → BLOCK
            if ($existingUser->is_verified) {
                return response()->json([
                    'message' => 'Email already registered'
                ], 400);
            }

            $verification = EmailVerification::where('user_id', $existingUser->id)->first();

            if (
                $verification &&
                now()->lessThan($verification->expires_at)
            ) {
                return response()->json([
                    'message' => 'OTP is still active. Please wait until it expires.',
                    'expires_at' => $verification->expires_at,
                    'email' => $existingUser->email,
                ], 429);
            }

            $sent = $this->sendOtpEmail($existingUser);

            return response()->json([
                'message' => $sent
                    ? 'Account not verified. OTP resent.'
                    : 'Account not verified. We could not send the OTP email, please try again shortly.',
                'email' => $existingUser->email
            ], $sent ? 200 : 502);
        }

        $user = User::create($validated);

        $sent = $this->sendOtpEmail($user, 'Welcome!');

        return response()->json([
            'message' => $sent
                ? 'OTP sent to email'
                : 'Account created, but the OTP email failed to send. Please request a new code.',
            'email'   => $user->email
        ], $sent ? 201 : 502);
    }

    public function verifyOtp(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'otp' => 'required'
        ]);

        $user = User::where('email', $request->email)->first();

        if (!$user) {
            return response()->json([
                'message' => 'User not found'
            ], 404);
        }

        $verification = EmailVerification::where('user_id', $user->id)->first();

        if (!$verification) {
            return response()->json([
                'message' => 'OTP not found'
            ], 404);
        }

        if ($verification->verification_code != $request->otp) {
            return response()->json([
                'message' => 'Invalid OTP'
            ], 400);
        }

        if (now()->greaterThan($verification->expires_at)) {
            return response()->json([
                'message' => 'OTP expired'
            ], 400);
        }

        $verification->update([
            'verified_at' => now(),
        ]);

        $user->update([
            'is_verified' => true,
            'email_verified_at' => now(),
        ]);

        $token = $user->createToken('mobile')->plainTextToken;

        return response()->json([
            'message' => 'OTP Verified successfully',
            'user' => $user,
            'token' => $token
        ]);
    }

    public function resendOtp(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
        ]);

        $user = User::where('email', $request->email)->first();

        if (!$user) {
            return response()->json([
                'message' => 'User not found'
            ], 404);
        }

        if ($user->is_verified) {
            return response()->json([
                'message' => 'Account already verified'
            ], 400);
        }

        $verification = EmailVerification::where('user_id', $user->id)->first();

        if (
            $verification &&
            now()->lessThan($verification->expires_at)
        ) {
            return response()->json([
                'message' => 'OTP is still active. Please wait until it expires.',
                'expires_at' => $verification->expires_at,
            ], 429);
        }

        $sent = $this->sendOtpEmail($user);

        return response()->json([
            'message' => $sent
                ? 'OTP has been resent to your email'
                : 'We could not send the OTP email, please try again shortly.',
            'email' => $user->email
        ], $sent ? 200 : 502);
    }

    // Generic mailer (same SMTP setup as sendOtpEmail)
    private function sendMail(User $user, string $subject, string $html): bool
    {
        $mail = new PHPMailer(true);

        try {
            $mail->isSMTP();
            $mail->Host = config('mail.mailers.smtp.host');
            $mail->SMTPAuth = true;
            $mail->Username = config('mail.mailers.smtp.username');
            $mail->Password = config('mail.mailers.smtp.password');
            $mail->SMTPSecure = config('mail.mailers.smtp.encryption', 'tls');
            $mail->Port = config('mail.mailers.smtp.port', 587);

            $mail->setFrom(config('mail.from.address'), config('mail.from.name'));
            $mail->addAddress($user->email);

            $mail->isHTML(true);
            $mail->Subject = $subject;
            $mail->Body = $html;
            $mail->send();

            return true;
        } catch (\Exception $e) {
            Log::error('Mail Error: ' . $mail->ErrorInfo);
            return false;
        }
    }

    // STEP 1: user enters email → we email a reset link
    public function forgotPassword(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
        ]);

        // Same response whether or not the email exists (no account enumeration)
        $response = response()->json([
            'message' => 'If that email is registered, we sent a password reset link.',
        ]);

        $user = User::where('email', $request->email)->first();

        if (!$user || !$user->is_active) {
            return $response;
        }

        // 60-second cooldown per account
        $recentlyRequested = PasswordResetToken::where('user_id', $user->id)
            ->where('created_at', '>', now()->subSeconds(60))
            ->exists();

        if ($recentlyRequested) {
            return $response;
        }

        // Plain token goes in the email; only the hash is stored
        $plainToken = Str::random(64);

        // one active reset link per user
        PasswordResetToken::where('user_id', $user->id)->delete();

        PasswordResetToken::create([
            'user_id'    => $user->id,
            'token'      => hash('sha256', $plainToken),
            'expires_at' => now()->addMinutes(30),
        ]);

        // Uses APP_URL / current host, so set APP_URL correctly in production
        $link = url('/reset-password') . '?' . http_build_query([
            'token' => $plainToken,
            'email' => $user->email,
        ]);

        $html = "
        <div style='font-family: Arial, sans-serif; max-width:600px; margin:auto; padding:20px; border:1px solid #e5e7eb; border-radius:10px;'>
            <h2 style='color:#16a34a; text-align:center;'>Lynn Ennia's Travelers Inn</h2>

            <p>Hello {$user->first_name},</p>

            <p>We received a request to reset your password. Click the button below to choose a new one:</p>

            <p style='text-align:center; margin:30px 0;'>
                <a href='{$link}'
                   style='background:#0d9488; color:#ffffff; padding:12px 28px; border-radius:8px; text-decoration:none; font-weight:bold;'>
                    Reset Password
                </a>
            </p>

            <p>This link will expire in <strong>30 minutes</strong>.</p>

            <p>If you did not request this, you can safely ignore this email. Your password will not change.</p>

            <hr>
            <small style='color:#6b7280;'>
                If the button doesn't work, copy and paste this link into your browser:<br>
                {$link}
            </small>
        </div>";

        $sent = $this->sendMail($user, 'Reset your password', $html);

        if (!$sent) {
            // remove the token so the user can retry right away
            PasswordResetToken::where('user_id', $user->id)->delete();
        }

        return $response;
    }


    public function forgotPasswordMobile(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
        ]);

        $response = response()->json([
            'message' => 'If that email is registered, we sent a password reset code.',
        ]);

        $user = User::where('email', $request->email)->first();

        if (!$user || !$user->is_active) {
            return $response;
        }

        // 60-second cooldown
        $recentlyRequested = PasswordResetToken::where('user_id', $user->id)
            ->where('created_at', '>', now()->subSeconds(60))
            ->exists();

        if ($recentlyRequested) {
            return $response;
        }

        // Generate 6-digit code
        $plainToken = (string) rand(100000, 999999);

        // Delete previous reset tokens
        PasswordResetToken::where('user_id', $user->id)->delete();

        // Store hashed OTP
        PasswordResetToken::create([
            'user_id'    => $user->id,
            'token'      => hash('sha256', $plainToken),
            'expires_at' => now()->addMinutes(30),
        ]);

        $html = "
    <div style='font-family: Arial, sans-serif; max-width:600px; margin:auto; padding:20px; border:1px solid #e5e7eb; border-radius:10px;'>

        <h2 style='color:#16a34a; text-align:center;'>
            Lynn Ennia's Travelers Inn
        </h2>

        <p>Hello {$user->first_name},</p>

        <p>We received a request to reset your password.
        Enter this 6-digit code in your mobile application:</p>

        <div style='
            text-align:center;
            font-size:36px;
            font-weight:bold;
            letter-spacing:8px;
            color:#16a34a;
            margin:25px 0;
        '>
            {$plainToken}
        </div>

        <p>This code will expire in <strong>30 minutes</strong>.</p>

        <p>If you did not request this, you can safely ignore this email.
        Your password will not change.</p>

        <hr>

        <small style='color:#6b7280;'>
            Please do not share this code with anyone.
        </small>

    </div>";

        $sent = $this->sendMail(
            $user,
            'Reset your password',
            $html
        );

        if (!$sent) {
            PasswordResetToken::where('user_id', $user->id)->delete();
        }

        return $response;
    }


    // VERIFY MOBILE PASSWORD RESET OTP
    public function verifyPasswordResetOtp(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'otp' => 'required|digits:6',
        ]);

        $user = User::where('email', $request->email)->first();

        if (!$user || !$user->is_active) {
            return response()->json([
                'message' => 'Invalid or expired reset code.',
            ], 400);
        }

        $record = PasswordResetToken::where('user_id', $user->id)
            ->whereNull('used_at')
            ->where('expires_at', '>', now())
            ->latest()
            ->first();

        if (!$record) {
            return response()->json([
                'message' => 'Invalid or expired reset code. Please request a new code.',
            ], 400);
        }

        // Maximum of 5 incorrect attempts
        if ($record->attempts >= 5) {
            return response()->json([
                'message' => 'Too many incorrect attempts. Please request a new reset code.',
            ], 429);
        }

        $submittedHash = hash('sha256', $request->otp);

        if (!hash_equals($record->token, $submittedHash)) {
            $record->increment('attempts');

            return response()->json([
                'message' => 'Incorrect reset code. Please try again.',
                'remaining_attempts' => max(0, 4 - $record->attempts),
            ], 400);
        }

        // OTP is correct
        $record->update([
            'verified_at' => now(),
        ]);

        return response()->json([
            'message' => 'Password reset code verified successfully.',
            'verified' => true,
        ]);
    }



    // STEP 2: user opens the link and submits a new password
    public function resetPassword(Request $request)
    {
        $request->validate([
            'email'    => 'required|email',
            'token'    => 'required|string',
            'password' => 'required|string|min:8|confirmed',
        ], [
            'password.confirmed' => 'Passwords do not match.',
            'password.min'       => 'Password must be at least 8 characters.',
        ]);

        $invalid = response()->json([
            'message' => 'This reset link is invalid or has expired. Please request a new one.',
        ], 400);

        $user = User::where('email', $request->email)->first();

        if (!$user) {
            return $invalid;
        }


        $record = PasswordResetToken::where('user_id', $user->id)
            ->where('token', hash('sha256', $request->token))
            ->whereNull('used_at')
            ->where('expires_at', '>', now())
            ->first();

        if (!$record) {
            return $invalid;
        }

        // MOBILE: six-digit OTP must be verified first
        if (
            preg_match('/^\d{6}$/', $request->token) &&
            !$record->verified_at
        ) {
            return response()->json([
                'message' => 'Please verify your reset code before changing your password.',
            ], 403);
        }


        $user->update([
            'password' => Hash::make($request->password),
        ]);

        $record->update(['used_at' => now()]);

        // log out of every device/session (web + mobile)
        $user->tokens()->delete();

        return response()->json([
            'message' => 'Your password has been reset. You can now sign in.',
        ]);
    }

    // public function adminLogin(Request $request)
    // {
    //     $request->validate([
    //         'email'    => 'required',
    //         'password' => 'required'
    //     ]);

    //     $user = User::where('email', $request->email)->first();

    //     if (!$user || !Hash::check($request->password, $user->password)) {
    //         return response()->json([
    //             'message' => 'Invalid email or password'
    //         ], 401);
    //     }

    //     // ONLY ADMIN + STAFF
    //     if (!in_array($user->role, ['admin', 'staff', 'cashier'])) {
    //         return response()->json([
    //             'message' => 'Access Denied'
    //         ], 403);
    //     }

    //     if (!$user->is_active) {
    //         return response()->json([
    //             'message' => 'Account inactive'
    //         ], 403);
    //     }

    //     $user->last_login = now();
    //     $user->save();

    //     if (strtolower($user->role) === 'staff') {

    //         $existingShift = Shift::where('opened_by', $user->id)
    //             ->whereNull('closed_at')
    //             ->first();

    //         if (!$existingShift) {

    //             $lastShift = Shift::where('opened_by', $user->id)
    //                 ->whereNotNull('closed_at')
    //                 ->latest('closed_at')
    //                 ->first();

    //             $startingCash = $lastShift
    //                 ? $lastShift->closed_cash
    //                 : 0;

    //             Shift::create([
    //                 'shift_number' => 'SHIFT-' . now()->format('Ymd-His'),
    //                 'opened_by' => $user->id,
    //                 'starting_cash' => $startingCash,
    //                 'expected_cash' => $startingCash,
    //                 'opened_at' => now(),
    //             ]);
    //         }
    //     }

    //     $token = $user->createToken('admin')->plainTextToken;

    //     return response()->json([
    //         'user' => $user,
    //         'token' => $token
    //     ]);
    // }

    public function adminLogin(Request $request)
    {
        $request->validate([
            'email'    => 'required',
            'password' => 'required',
            'remember' => 'sometimes|boolean',
        ]);

        $user = User::where('email', $request->email)->first();

        if (!$user || !Hash::check($request->password, $user->password)) {
            return response()->json([
                'message' => 'Invalid email or password'
            ], 401);
        }

        if ($user->role === 'guest' && !$user->is_verified) {
            $verification = EmailVerification::where('user_id', $user->id)->first();
            $otpActive = $verification && now()->lessThan($verification->expires_at);
            $sent = $otpActive ? true : $this->sendOtpEmail($user);

            return response()->json([
                'message' => $sent
                    ? 'Account not verified. Please enter the OTP sent to your email.'
                    : 'Account not verified, and the OTP email failed to send. Please try again shortly.',
                'needs_verification' => true,
                'email' => $user->email,
            ], 403);
        }

        if (!in_array($user->role, ['admin', 'staff', 'cashier', 'guest'])) {
            return response()->json([
                'message' => 'Access Denied'
            ], 403);
        }

        if (!$user->is_active) {
            return response()->json([
                'message' => 'Account inactive'
            ], 403);
        }

        $user->last_login = now();
        $user->save();

        $remember  = $request->boolean('remember');
        $expiresAt = $remember ? now()->addDays(7) : now()->addHours(8);

        $token = $user->createToken('admin', ['*'], $expiresAt)->plainTextToken;

        return response()->json([
            'user' => $user,
            'token' => $token
        ]);
    }

    public function mobileLogin(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'password' => 'required',
            'remember' => 'sometimes|boolean',
        ]);

        $user = User::where('email', $request->email)->first();

        if (!$user || !Hash::check($request->password, $user->password)) {
            return response()->json(['message' => 'Invalid credentials'], 401);
        }

        if (!in_array($user->role, ['guest', 'housekeeper'])) {
            return response()->json([
                'message' => 'Access Denied'
            ], 403);
        }

        if (!$user->is_active) {
            return response()->json([
                'message' => 'Account inactive'
            ], 403);
        }

        $user->last_login = now();
        $user->save();

        if (!$user->is_verified && $user->role === 'guest') {

            $verification = EmailVerification::where('user_id', $user->id)->first();

            if (
                $verification &&
                now()->lessThan($verification->expires_at)
            ) {
                return response()->json([
                    'message' => 'Account not verified. Your current OTP is still valid.',
                    'expires_at' => $verification->expires_at,
                    'email' => $user->email,
                ], 403);
            }

            $sent = $this->sendOtpEmail($user);

            return response()->json([
                'message' => $sent
                    ? 'OTP sent. Please verify your account'
                    : 'Account not verified, and the OTP email failed to send. Please try again shortly.',
                'email' => $user->email
            ], 403);
        }

        $remember = $request->boolean('remember');

        $expiresAt = $remember
            ? now()->addDays(7)
            : now()->addHours(8);

        $token = $user->createToken(
            'mobile',
            ['*'],
            $expiresAt
        )->plainTextToken;

        return response()->json([
            'user' => $user,
            'token' => $token
        ]);
    }

    // LOGOUT
    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json([
            'message' => 'Logged out successfully'
        ]);
    }


    //GET AUTH USER (optional)
    public function me(Request $request)
    {
        return response()->json($request->user());
    }
}

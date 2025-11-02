import {
    Controller,
    Post,
    Body,
    Get,
    UseGuards,
    Req,
    UnauthorizedException,
    BadRequestException,
} from '@nestjs/common';
import { AuthService } from '../services/auth.service';
import { JwtAuthGuard } from '../guards/auth.guard';

class LoginDto {
    email: string | undefined;
    password: string | undefined;
}

class TokenDto {
    refreshToken: string | undefined;
}

class RegisterDto {
    email: string | undefined;
    password: string | undefined;
    confirmPassword: string | undefined;
    name: string | undefined;
}

@Controller('auth')
export class AuthController {
    constructor(private authService: AuthService) { }

    @Post('register')
    async register(@Body() dto: RegisterDto) {
        if (!dto || typeof dto !== 'object') {
            throw new BadRequestException('Missing request body');
        }
        if (dto.password !== dto.confirmPassword) {
            throw new BadRequestException('Passwords do not match');
        }
        if (!dto.email || !dto.password || !dto.name) {
            throw new BadRequestException('Missing fields');
        }
        const existed = await this.authService.findByEmail(dto.email);
        if (existed) {
            throw new BadRequestException('Email already exists');
        }
        return this.authService.register(dto.email, dto.password, dto.name);
    }

    @Post('login')
    async login(@Body() dto: LoginDto) {
        if (!dto || typeof dto !== 'object') {
            throw new BadRequestException('Missing request body');
        }
        if (!dto.email || !dto.password) {
            throw new BadRequestException('Missing email or password');
        }
        return this.authService.login(dto.email, dto.password);
    }

    @Post('refresh')
    async refresh(@Body() dto: TokenDto) {
        if (!dto || typeof dto !== 'object') {
            throw new BadRequestException('Missing request body');
        }
        if (!dto.refreshToken) throw new UnauthorizedException();
        return this.authService.refresh(dto.refreshToken);
    }

    @UseGuards(JwtAuthGuard)
    @Post('logout')
    async logout(@Req() req: any, @Body() dto: TokenDto) {
        if (!dto || typeof dto !== 'object') {
            throw new BadRequestException('Missing request body');
        }
        const userId = req.user.userId;
        const user = await this.authService.getUser(userId);
        if (!user) {
            throw new UnauthorizedException();
        }
        console.log(await this.authService.getTokens(userId));
        const hasToken = await this.authService
            .getTokens(userId)
            .then(tokens =>
                tokens.some(t => t.token === dto.refreshToken),
            );
        if (!hasToken) {
            throw new UnauthorizedException('Refresh token does not belong to user');
        }
        if (!dto.refreshToken) {
            throw new UnauthorizedException();
        }
        return this.authService.logout(dto.refreshToken);
    }

    @UseGuards(JwtAuthGuard)
    @Get('me')
    async me(@Req() req: any) {
        return this.authService.getUser(req.user.userId);
    }
}